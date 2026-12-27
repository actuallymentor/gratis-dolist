import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import WebSocket from 'ws'

// The Worker as the phone apps use it: bearer tokens instead of cookies, no browser Origin (apps/worker/src/index.js)

test.skip( ( { browserName } ) => browserName !== `chromium`, `no browser involved: once is enough` )

const NATIVE = { 'x-dolist-client': `native` }
const URL_BASE = `http://localhost:8787`

// A fresh tenant per test; Playwright's request context would also keep any cookie it's handed
const tenant = async request => {
    const id = randomUUID()
    const cookie = `dolist_tenant=${ id }`
    const call = ( path, { headers, ...options } = {} ) => request.fetch( path, { ...options, headers: { cookie, ...headers } } )
    return { id, cookie, call }
}

const sign_in = async ( call, email, headers = NATIVE ) => {
    await call( `/api/email-link`, { method: `POST`, headers, data: { email } } )
    const { code } = await ( await call( `/api/e2e/outbox?email=${ encodeURIComponent( email ) }` ) ).json()
    return call( `/api/login/email`, { method: `POST`, headers, data: { email, code, label: `Dolist on Android` } } )
}

const socket = ( headers, query = `` ) => new Promise( resolve => {
    const ws = new WebSocket( `${ URL_BASE.replace( `http`, `ws` ) }/sync${ query }`, { headers } )
    ws.on( `open`, () => resolve( ws ) )
    ws.on( `error`, () => resolve( null ) )
} )

test( `a phone signs in by code, gets a token and no cookie, syncs, and signs out`, async ( { request } ) => {

    const { cookie, call } = await tenant( request )
    const response = await sign_in( call, `phone@example.com` )
    expect( response.status() ).toBe( 200 )
    expect( response.headers()[ `set-cookie` ] ).toBeUndefined()
    const { token, session_id, created } = await response.json()
    expect( { created, has_token: token.length > 40 } ).toEqual( { created: true, has_token: true } )

    const headers = { ...NATIVE, authorization: `Bearer ${ token }` }
    expect( await ( await call( `/api/session`, { headers } ) ).json() ).toMatchObject( { signed_in: true, session_id, email: `phone@example.com` } )

    // React Native's WebSocket may send any Origin; the token alone decides
    const ws = await socket( { cookie, ...headers, origin: `https://elsewhere.example` } )
    expect( ws ).not.toBeNull()

    // Signing out closes the live socket for good (4401 = don't retry). Ask for the hashes first, as every real
    // client does: wrangler dev only finishes closing a socket that has spoken
    ws.send( `S\n["r1",1,""]` )
    await new Promise( resolve => ws.once( `message`, resolve ) )
    const closed = new Promise( resolve => ws.on( `close`, resolve ) )
    expect( ( await call( `/api/logout`, { method: `POST`, headers } ) ).status() ).toBe( 200 )
    expect( await closed ).toBe( 4401 )
    expect( await ( await call( `/api/session`, { headers } ) ).json() ).toMatchObject( { signed_in: false } )
    expect( await socket( { cookie, ...headers } ) ).toBeNull()
} )

test( `a browser never sees a token, and a cookie never works as a native request`, async ( { request } ) => {

    const { cookie, call } = await tenant( request )
    const response = await sign_in( call, `browser@example.com`, { origin: URL_BASE } )
    expect( await response.json() ).not.toHaveProperty( `token` )
    const [ session ] = response.headers()[ `set-cookie` ].split( `;` )
    const with_session = { cookie: `${ cookie }; ${ session }` }

    // The cookie works from our own pages only
    expect( ( await call( `/api/logout`, { method: `POST`, headers: with_session } ) ).status() ).toBe( 403 )
    expect( ( await call( `/api/logout`, { method: `POST`, headers: { ...with_session, origin: `https://evil.example` } } ) ).status() ).toBe( 403 )

    // Claiming to be native (or a made-up token) drops the cookie's authority rather than the origin check around it
    for( const claim of [ NATIVE, { authorization: `Bearer nope` }, { authorization: `` } ] ) {
        const headers = { ...with_session, ...claim, origin: `https://evil.example` }
        expect( [ 401, 403 ] ).toContain( ( await call( `/api/logout`, { method: `POST`, headers } ) ).status() )
        expect( await socket( headers ) ).toBeNull()
    }
    expect( await ( await call( `/api/session`, { headers: with_session } ) ).json() ).toMatchObject( { signed_in: true } )

    // And no page elsewhere gets to send those headers: the preflight is refused
    const preflight = await call( `/api/login/email`, { method: `OPTIONS`, headers: { origin: `https://evil.example`, 'access-control-request-headers': `x-dolist-client` } } )
    expect( preflight.headers()[ `access-control-allow-origin` ] ).toBeUndefined()
} )

test( `tasks that belong to another account are refused before anything syncs`, async ( { request } ) => {

    const { cookie, call } = await tenant( request )
    const { token } = await ( await sign_in( call, `owner@example.com` ) ).json()
    const headers = { ...NATIVE, authorization: `Bearer ${ token }` }
    const { user_id } = await ( await call( `/api/session`, { headers } ) ).json()

    const ws = await socket( { cookie, ...headers }, `?owner=${ encodeURIComponent( user_id ) }` )
    expect( ws ).not.toBeNull()
    ws.close()
    expect( await socket( { cookie, ...headers }, `?owner=someone-else` ) ).toBeNull()
} )

test( `no app update to offer is a 204, not the web page`, async ( { request } ) => {
    const headers = { 'expo-platform': `android`, 'expo-runtime-version': `999999`, 'expo-protocol-version': `1` }
    const response = await request.get( `/api/updates`, { headers } )
    expect( response.status() ).toBe( 204 )
    expect( response.headers()[ `expo-protocol-version` ] ).toBe( `1` )
    expect( ( await request.get( `/ota/assets/gone.js` ) ).status() ).toBe( 404 )
    expect( ( await request.get( `/api/updates` ) ).status() ).toBe( 400 )
    expect( ( await request.get( `/api/updates`, { headers: { ...headers, 'expo-runtime-version': `../../index` } } ) ).status() ).toBe( 400 )
} )
