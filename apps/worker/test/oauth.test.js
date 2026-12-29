import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

// ChatGPT (and its dots) as an OAuth client: named by the URL of a document it hosts, proving itself with a signed
// assertion instead of a secret. e2e can't play that part (it has no public https site), so its two files are served here

vi.mock( `cloudflare:workers`, () => ( { DurableObject: class {
    constructor( ctx, env ) {
        Object.assign( this, { ctx, env } ) 
    } 
}, WorkerEntrypoint: class {} } ) )

const ORIGIN = `https://dolist.example`
const CHATGPT = {
    client_id: `https://chatgpt.com/oauth/client.json`,
    client_name: `ChatGPT`,
    redirect_uris: [ `https://chatgpt.com/connector_platform_oauth_redirect` ],
    token_endpoint_auth_method: `private_key_jwt`,
    token_endpoint_auth_methods_supported: [ `none`, `private_key_jwt` ],
    grant_types: [ `authorization_code`, `refresh_token`, `urn:ietf:params:oauth:grant-type:jwt-bearer` ],
    response_types: [ `code` ],
    token_endpoint_auth_signing_alg: `RS256`,
    jwks_uri: `https://chatgpt.com/oauth/jwks.json`,
}

const b64 = value => Buffer.from( typeof value === `string` ? value : JSON.stringify( value ) ).toString( `base64url` )

let keys
let oauth_of
let auth

beforeAll( async () => {

    globalThis.Cloudflare = { compatibilityFlags: { global_fetch_strictly_public: true } }
    keys = await crypto.subtle.generateKey( { name: `RSASSA-PKCS1-v1_5`, modulusLength: 2048, publicExponent: new Uint8Array( [ 1, 0, 1 ] ), hash: `SHA-256` }, true, [ `sign`, `verify` ] )
    const jwk = await crypto.subtle.exportKey( `jwk`, keys.publicKey )
    const files = { [ CHATGPT.client_id ]: CHATGPT, [ CHATGPT.jwks_uri ]: { keys: [ { ...jwk, kid: `k1`, use: `sig`, alg: `RS256` } ] } }
    vi.stubGlobal( `fetch`, async input => {
        const url = String( input.url ?? input )
        return files[ url ] ? Response.json( files[ url ] ) : new Response( null, { status: 404 } )
    } )

    // The real Auth object on a real SQLite
    const { Auth } = await import( `../src/auth.js` )
    const db = new DatabaseSync( `:memory:` )
    const exec = ( query, ...bindings ) => {
        if( bindings.length || /^\s*SELECT/.test( query ) ) return db.prepare( query ).all( ...bindings )
        db.exec( query )
        return []
    }

    // As production was: keys that could only add tasks, before there was anything else
    db.exec( `CREATE TABLE api_keys ( id TEXT PRIMARY KEY, user_id TEXT NOT NULL, key_hash TEXT UNIQUE NOT NULL, hint TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, last_used INTEGER )` )
    db.prepare( `INSERT INTO api_keys VALUES ( 'old', 'u1', ?, 'dl_old', 'Old', 1, NULL )` ).run( createHash( `sha256` ).update( `dl_old` ).digest( `hex` ) )
    auth = new Auth( { storage: { sql: { exec } } }, { ORIGIN } );
    ( { oauth_of } = await import( `../src/oauth.js` ) )
} )

const context = () => ( {
    env: { ORIGIN, AUTH: { idFromName: name => name, get: () => auth } },
    req: { header: () => undefined, raw: { headers: new Headers() } },
    executionCtx: { waitUntil: () => {} },
} )

const assertion = async ( { key = keys.privateKey, ...claims } = {} ) => {
    const now = Math.floor( Date.now() / 1000 )
    const head = `${ b64( { alg: `RS256`, kid: `k1`, typ: `JWT` } ) }.${ b64( { iss: CHATGPT.client_id, sub: CHATGPT.client_id, aud: ORIGIN, jti: randomUUID(), iat: now, exp: now + 60, ...claims } ) }`
    return `${ head }.${ Buffer.from( await crypto.subtle.sign( `RSASSA-PKCS1-v1_5`, key, Buffer.from( head ) ) ).toString( `base64url` ) }`
}

const token = ( oauth, body ) => oauth.handle( new Request( `${ ORIGIN }/oauth/token`, { method: `POST`, body: new URLSearchParams( body ) } ) )

// Up to the code ChatGPT gets back
const allowed = async oauth => {
    const verifier = randomBytes( 32 ).toString( `base64url` )
    const query = new URLSearchParams( {
        response_type: `code`, client_id: CHATGPT.client_id, redirect_uri: CHATGPT.redirect_uris[ 0 ], state: `s`, scope: `tasks:add offline_access`, resource: `${ ORIGIN }/mcp`,
        code_challenge: createHash( `sha256` ).update( verifier ).digest( `base64url` ), code_challenge_method: `S256`,
    } )
    const request = await oauth.api.parseAuthRequest( new Request( `${ ORIGIN }/authorize?${ query }` ) )
    const { redirectTo } = await oauth.api.completeAuthorization( { request, userId: `user-1`, metadata: {}, scope: request.scope, props: {} } )
    const back = new URL( redirectTo ).searchParams
    return { back, exchange: { grant_type: `authorization_code`, client_id: CHATGPT.client_id, code: back.get( `code` ), code_verifier: verifier, redirect_uri: CHATGPT.redirect_uris[ 0 ], resource: `${ ORIGIN }/mcp`, client_assertion_type: `urn:ietf:params:oauth:client-assertion-type:jwt-bearer` } }
}

describe( `ChatGPT as an OAuth client`, () => {

    afterEach( () => vi.useRealTimers() )

    it( `connects with a signed assertion, and stays connected for as long as it's used`, async () => {

        const oauth = oauth_of( context() )
        const { back, exchange } = await allowed( oauth )
        expect( back.get( `iss` ) ).toBe( ORIGIN )

        const response = await token( oauth, { ...exchange, client_assertion: await assertion() } )
        expect( response.status ).toBe( 200 )
        let tokens = await response.json()
        expect( await oauth.validate( tokens.access_token ) ).toMatchObject( { userId: `user-1`, clientId: CHATGPT.client_id, scope: [ `tasks:add`, `offline_access` ] } )

        // Used every few months, for two years: never asks again
        vi.useFakeTimers( { toFake: [ `Date` ], now: Date.now() } )
        for( let month = 0; month < 24; month += 6 ) {
            vi.setSystemTime( Date.now() + 180 * 86_400_000 )
            expect( await oauth.validate( tokens.access_token ) ).toBeNull()
            const refreshed = await token( oauth, { grant_type: `refresh_token`, client_id: CHATGPT.client_id, refresh_token: tokens.refresh_token, client_assertion_type: exchange.client_assertion_type, client_assertion: await assertion() } )
            expect( refreshed.status ).toBe( 200 )
            tokens = await refreshed.json()
            expect( await oauth.validate( tokens.access_token ) ).toMatchObject( { userId: `user-1` } )
        }

        // Left alone for over a year: disconnected
        vi.setSystemTime( Date.now() + 366 * 86_400_000 )
        expect( ( await token( oauth, { grant_type: `refresh_token`, client_id: CHATGPT.client_id, refresh_token: tokens.refresh_token, client_assertion_type: exchange.client_assertion_type, client_assertion: await assertion() } ) ).status ).toBe( 400 )
    } )

    it( `refuses someone else signing as ChatGPT`, async () => {
        const oauth = oauth_of( context() )
        const { exchange } = await allowed( oauth )
        const stranger = await crypto.subtle.generateKey( { name: `RSASSA-PKCS1-v1_5`, modulusLength: 2048, publicExponent: new Uint8Array( [ 1, 0, 1 ] ), hash: `SHA-256` }, true, [ `sign`, `verify` ] )
        expect( ( await token( oauth, { ...exchange, client_assertion: await assertion( { key: stranger.privateKey } ) } ) ).status ).toBe( 401 )
    } )

    it( `stays disconnected when a refresh was under way`, async () => {

        const oauth = oauth_of( context() )
        const { exchange } = await allowed( oauth )
        const tokens = await ( await token( oauth, { ...exchange, client_assertion: await assertion() } ) ).json()
        const [ user_id, grant_id ] = tokens.refresh_token.split( `:` )

        // Disconnect lands between the refresh reading the grant and writing it back
        const { kv_put } = auth
        auth.kv_put = async ( ...args ) => {
            auth.kv_put = kv_put
            await oauth.api.revokeGrant( grant_id, user_id )
            return auth.kv_put( ...args )
        }
        const refreshed = await ( await token( oauth, { grant_type: `refresh_token`, client_id: CHATGPT.client_id, refresh_token: tokens.refresh_token, client_assertion_type: exchange.client_assertion_type, client_assertion: await assertion() } ) ).json()
        expect( auth.kv_put ).toBe( kv_put )
        expect( refreshed.access_token ? await oauth.validate( refreshed.access_token ) : null ).toBeNull()
        expect( ( await oauth.api.listUserGrants( user_id ) ).items.some( ( { id } ) => id === grant_id ) ).toBe( false )
    } )

    it( `forgets registered apps nobody connected, and keeps the ones in use`, () => {

        const now = Date.now() / 1000
        const old = JSON.stringify( { registrationDate: now - 31 * 86_400 } )
        auth.kv_put( `client:unused`, old, null, null )
        auth.kv_put( `client:used`, old, null, null )
        auth.kv_put( `client:new`, JSON.stringify( { registrationDate: now } ), null, null )
        auth.kv_put( `grant:someone:1`, JSON.stringify( { clientId: `used` } ), null, null )

        auth.may_register( `192.0.2.1` )
        expect( auth.kv_list( { prefix: `client:` } ).keys.map( ( { name } ) => name ) ).toEqual( [ `client:new`, `client:used` ] )
    } )

    it( `keeps a connection from when apps could only add tasks to that, and says how to get the rest`, async () => {

        const { default: app } = await import( `../src/public.js` )
        const asked = []
        const sync = { run_tool: async name => ( asked.push( name ), { reply: { ran: name } } ), add_task: async task => ( asked.push( task ), { id: `t1` } ) }
        const env = { ...context().env, SYNC: { idFromName: name => name, get: () => sync } }
        const call = async ( bearer, name, args = {} ) => {
            const response = await app.fetch( new Request( `${ ORIGIN }/mcp`, {
                method: `POST`,
                headers: { authorization: `Bearer ${ bearer }`, 'content-type': `application/json`, accept: `application/json, text/event-stream`, 'mcp-protocol-version': `2025-06-18` },
                body: JSON.stringify( { jsonrpc: `2.0`, id: 1, method: `tools/call`, params: { name, arguments: args } } ),
            } ), env, context().executionCtx )
            const text = await response.text()
            return JSON.parse( text.match( /^data: (.*)$/m )?.[ 1 ] ?? text ).result
        }

        // A key from then, and a grant from then
        const oauth = oauth_of( context() )
        const { exchange } = await allowed( oauth )
        const { access_token } = await ( await token( oauth, { ...exchange, client_assertion: await assertion() } ) ).json()
        for( const old of [ `dl_old`, access_token ] ) {
            expect( ( await call( old, `add_task`, { title: `x` } ) ).structuredContent ).toEqual( { id: `t1`, title: `x`, url: `${ ORIGIN }/triage?task=t1` } )

            // A project or parent would tell what exists
            for( const more of [ { project: `Work` }, { parent_id: `t0` } ] ) expect( ( await call( old, `add_task`, { title: `x`, ...more } ) ).isError ).toBe( true )
            const refused = await call( old, `get_triage` )
            expect( refused ).toMatchObject( { isError: true, content: [ { text: expect.stringContaining( `connect Dolist again` ) } ] } )
            expect( refused._meta[ `mcp/www_authenticate` ][ 0 ] ).toContain( `insufficient_scope` )
        }
        expect( asked ).toEqual( [ { title: `x`, notes: `` }, { title: `x`, notes: `` } ] )

        // New ones open everything
        const { key } = await auth.create_key( `u1`, `New`, true )
        expect( await auth.check_key( ( await auth.create_key( `u2`, `From an old app` ) ).key ) ).toMatchObject( { full: false } )
        expect( ( await call( key, `get_triage` ) ).content[ 0 ].text ).toBe( `{"ran":"get_triage"}` )
        expect( auth.keys( `u1` ).map( ( { name, full } ) => [ name, full ] ) ).toEqual( [ [ `New`, true ], [ `Old`, false ] ] )
    } )
} )
