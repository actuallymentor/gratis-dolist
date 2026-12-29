import { expect, test } from '@playwright/test'
import { createHash, randomBytes } from 'node:crypto'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { close_devices, device, mail, new_email, sign_in_by_code, tenant } from './account.js'

// Tasks from elsewhere: API keys and OAuth (as ChatGPT and other AI apps connect), adding tasks, and through MCP all of them

test.afterEach( close_devices )

const BASE = `http://localhost:8787`
const CALLBACK = `https://chat.example.com/oauth/callback`

// Another service: no browser, no cookies of ours except the test's own deployment
const outside = tenant_id => ( path, { headers, ...options } = {} ) => fetch( new URL( path, BASE ), { redirect: `manual`, ...options, headers: { cookie: `dolist_tenant=${ tenant_id }`, ...Object.fromEntries( new Headers( headers ) ) } } )
const post_json = ( call, path, body, headers ) => call( path, { method: `POST`, headers: { 'content-type': `application/json`, ...headers }, body: JSON.stringify( body ) } )
const post_form = ( call, path, body ) => call( path, { method: `POST`, body: new URLSearchParams( body ) } )

const make_key = async ( page, name ) => {
    await page.goto( `/settings` )

    // WebKit on a busy machine can lose focus between Playwright's focus and its typing: the text then goes nowhere
    await expect( async () => {
        await page.getByLabel( `API key name` ).fill( name )
        await expect( page.getByLabel( `API key name` ) ).toHaveValue( name, { timeout: 1000 } )
    } ).toPass()
    await page.getByRole( `button`, { name: `Create`, exact: true } ).click()
    const key = await page.locator( `[data-new-key]` ).textContent()
    expect( key ).toMatch( /^dl_[\w-]{43}$/ )
    return key
}

// An app asks to connect: registers, then opens our page with a PKCE challenge
const app_request = async ( call, overrides = {} ) => {
    const registered = await post_json( call, `/oauth/register`, { client_name: `Chat Example`, redirect_uris: [ CALLBACK ], token_endpoint_auth_method: `none` } )
    expect( registered.status ).toBe( 201 )
    const { client_id } = await registered.json()
    const verifier = randomBytes( 32 ).toString( `base64url` )
    const query = new URLSearchParams( {
        response_type: `code`, client_id, redirect_uri: CALLBACK, state: `st4te`, resource: `${ BASE }/mcp`, scope: `tasks:add offline_access`,
        code_challenge: createHash( `sha256` ).update( verifier ).digest( `base64url` ), code_challenge_method: `S256`, ...overrides,
    } )
    return { client_id, verifier, url: `/authorize?${ query }` }
}

// Where the browser was sent back to, without that site existing
const sent_back = async ( page, click ) => {
    await page.route( `https://chat.example.com/**`, route => route.fulfill( { body: `back in the app` } ) )
    await click()
    await page.waitForURL( `${ CALLBACK }**` )
    return new URL( page.url() ).searchParams
}

const mcp_client = async ( call, token ) => {
    const client = new Client( { name: `test`, version: `1.0.0` } )
    await client.connect( new StreamableHTTPClientTransport( new URL( `${ BASE }/mcp` ), { fetch: call, requestInit: { headers: { authorization: `Bearer ${ token }` } } } ) )
    return client
}

test( `an API key adds a task that shows up live in Triage, and can do nothing else`, async ( { browser } ) => {

    const id = tenant()
    const call = outside( id )
    const { page } = await device( browser, id )
    await sign_in_by_code( page, new_email() )
    const key = await make_key( page, `Shortcuts` )
    const headers = { authorization: `Bearer ${ key }` }

    // Already open on Triage: it arrives without a reload. The text stays text: no date, project or label is read from it
    await page.getByRole( `link`, { name: `Triage` } ).first().click()
    await expect( page.getByRole( `heading`, { name: `Triage` } ) ).toBeVisible()
    const added = await post_json( call, `/api/v1/tasks`, { title: `Pay  #rent tomorrow`, notes: `From the bank\nhttps://bank.example` }, headers )
    expect( added.status ).toBe( 201 )
    const task = await added.json()
    expect( task ).toMatchObject( { title: `Pay #rent tomorrow`, url: `${ BASE }/triage?task=${ task.id }` } )
    await expect( page.getByRole( `article` ).filter( { hasText: `Pay #rent tomorrow` } ) ).toBeVisible()

    // The link in the reply opens it
    await page.goto( task.url )
    await expect( page.getByRole( `dialog` ) ).toContainText( `From the bank` )

    // Correcting a word doesn't make a date of the others: it stays in Triage
    await page.getByLabel( `Title`, { exact: true } ).fill( `Pay the #rent tomorrow` )
    await page.keyboard.press( `Enter` )
    await page.keyboard.press( `Escape` )
    await expect( page.getByRole( `article` ).filter( { hasText: `Pay the #rent tomorrow` } ) ).toBeVisible()

    // The key opens nothing but that
    for( const path of [ `/api/devices`, `/api/keys`, `/api/snapshots`, `/api/apps`, `/sync` ] ) {
        expect( ( await call( path, { headers } ) ).status, path ).toBe( 401 )
    }

    // Revoked = out
    page.on( `dialog`, dialog => dialog.accept() )
    await page.goto( `/settings` )
    await expect( page.locator( `[data-key="Shortcuts"]` ) ).toContainText( `last used` )
    await page.getByRole( `button`, { name: `Revoke Shortcuts` } ).click()
    await expect( page.locator( `[data-key="Shortcuts"]` ) ).toHaveCount( 0 )
    expect( ( await post_json( call, `/api/v1/tasks`, { title: `Too late` }, headers ) ).status ).toBe( 401 )
} )

test( `the API explains bad requests, repeats safely and stops floods`, async ( { browser, browserName } ) => {

    test.skip( browserName !== `chromium`, `no browser involved: once is enough` )
    const id = tenant()
    const call = outside( id )
    const { page } = await device( browser, id )
    await sign_in_by_code( page, new_email() )
    const headers = { authorization: `Bearer ${ await make_key( page, `Script` ) }` }
    const add = ( body, extra ) => post_json( call, `/api/v1/tasks`, body, { ...headers, ...extra } )

    expect( ( await post_json( call, `/api/v1/tasks`, { title: `x` } ) ).status ).toBe( 401 )
    for( const body of [ {}, { title: `  ` }, { title: 5 }, { title: `x`, notes: {} }, { title: `x`.repeat( 501 ) }, null, [] ] ) {
        const response = await add( body )
        expect( response.status, JSON.stringify( body ) ).toBe( 400 )
        expect( await response.json() ).toHaveProperty( `error` )
    }
    expect( ( await add( { title: `x`, notes: `x`.repeat( 300_000 ) } ) ).status ).toBe( 413 )

    // A retry is the same task, and never tells what became of it
    const first = await add( { title: `Once` }, { 'idempotency-key': `order-1` } )
    const again = await add( { title: `Once` }, { 'idempotency-key': `order-1` } )
    expect( [ first.status, again.status ] ).toEqual( [ 201, 200 ] )
    const { id: once_id, url: once_url } = await first.json()
    expect( await again.json() ).toEqual( { id: once_id, url: once_url } )
    await page.goto( ( await ( await add( { title: `Once` }, { 'idempotency-key': `order-1` } ) ).json() ).url )
    await page.getByLabel( `Title`, { exact: true } ).fill( `Once, private` )
    await page.keyboard.press( `Escape` )
    await page.goto( `/settings` )
    await expect( page.getByLabel( `Sync status` ) ).toHaveText( `Synced` )
    expect( await ( await add( { title: `Once` }, { 'idempotency-key': `order-1` } ) ).text() ).not.toContain( `private` )

    const flood = await Promise.all( Array.from( { length: 65 }, ( _, index ) => add( { title: `Flood ${ index }` } ) ) )
    expect( flood.filter( ( { status } ) => status === 429 ) ).toHaveLength( 6 ) // 60 a minute, one was used above
} )

test( `an AI app connects: sign in, allow, use the tasks, stay connected, disconnect`, async ( { browser } ) => {

    const id = tenant()
    const call = outside( id )
    const { page } = await device( browser, id )

    // It finds its way from the MCP address alone
    const refused = await call( `/mcp`, { method: `POST` } )
    expect( refused.status ).toBe( 401 )
    const [ , metadata_url ] = /resource_metadata="([^"]+)"/.exec( refused.headers.get( `www-authenticate` ) )
    const { resource, authorization_servers: [ issuer ] } = await ( await call( metadata_url ) ).json()
    expect( { resource, issuer } ).toEqual( { resource: `${ BASE }/mcp`, issuer: BASE } )
    const server = await ( await call( `/.well-known/oauth-authorization-server` ) ).json()
    expect( server ).toMatchObject( {
        issuer, authorization_endpoint: `${ BASE }/authorize`, token_endpoint: `${ BASE }/oauth/token`, code_challenge_methods_supported: [ `S256` ],
        client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true, scopes_supported: [ `tasks`, `tasks:add`, `offline_access` ],
    } )
    expect( server.token_endpoint_auth_methods_supported ).toEqual( expect.arrayContaining( [ `none`, `private_key_jwt` ] ) )

    // Not signed in: signing in is a step on the way, then the question
    const email = new_email()
    const { client_id, verifier, url } = await app_request( call )
    await page.goto( url )
    await page.getByLabel( `Email`, { exact: true } ).fill( email )
    await page.getByRole( `button`, { name: `Email me a link` } ).click()
    await expect( page.getByText( `Sent to ${ email }` ) ).toBeVisible()
    await page.getByLabel( `Code from the email` ).fill( ( await mail( page, email ) ).code )
    await page.getByRole( `button`, { name: `Sign in`, exact: true } ).click()
    await expect( page.getByRole( `heading`, { name: `Connect Chat Example?` } ) ).toBeVisible()
    await expect( page.getByRole( `main` ) ).toContainText( email )
    await expect( page.getByRole( `main` ) ).toContainText( `chat.example.com` )
    await expect( page.getByRole( `main` ) ).toContainText( `Name not verified` )

    // A page from before full access promised less than this gives: its yes doesn't count
    const old_yes = await page.evaluate( async () => {
        const { user_id } = await ( await fetch( `/api/session` ) ).json()
        const response = await fetch( `/api/authorize`, { method: `POST`, headers: { 'content-type': `application/json` }, body: JSON.stringify( { query: location.search.slice( 1 ), allow: true, user_id } ) } )
        return { status: response.status, ...await response.json() }
    } )
    expect( old_yes ).toMatchObject( { status: 409, error: expect.stringContaining( `Dolist was updated` ) } )

    const back = await sent_back( page, () => page.getByRole( `button`, { name: `Allow` } ).click() )
    expect( Object.fromEntries( back ) ).toMatchObject( { state: `st4te`, iss: BASE } )

    // Allowed, but the app hasn't picked it up: not connected yet
    await page.goto( `/settings` )
    await expect( page.getByRole( `heading`, { name: `Connections` } ) ).toBeVisible()
    expect( await page.evaluate( () => fetch( `/api/apps` ).then( response => response.json() ) ) ).toEqual( [] )

    // The code is worth nothing without the app's own verifier, and works once
    const exchange = { grant_type: `authorization_code`, client_id, code: back.get( `code` ), redirect_uri: CALLBACK, resource }
    expect( ( await post_form( call, `/oauth/token`, { ...exchange, code_verifier: randomBytes( 32 ).toString( `base64url` ) } ) ).status ).toBe( 400 )
    const tokens = await ( await post_form( call, `/oauth/token`, { ...exchange, code_verifier: verifier } ) ).json()
    expect( tokens ).toMatchObject( { token_type: `bearer`, refresh_token: expect.any( String ) } )

    // As an MCP client: it adds a task, and that's in Triage
    const client = await mcp_client( call, tokens.access_token )
    const use = async ( name, args = {} ) => JSON.parse( ( await client.callTool( { name, arguments: args } ) ).content[ 0 ].text )
    const { task: plants } = await use( `add_task`, { title: `Water the plants`, notes: `All of them` } )
    expect( plants.title ).toBe( `Water the plants` )
    expect( ( await client.callTool( { name: `add_task`, arguments: { title: ` ` } } ) ).isError ).toBe( true )
    await page.goto( `/triage` )
    const card = page.getByRole( `article` ).filter( { hasText: `Water the plants` } )
    await expect( card ).toBeVisible()

    // What the user does here, it reads; what it changes, shows up here without a reload. Both have the same "today"
    await page.goto( `/horizons` )
    await expect( page.getByRole( `region`, { name: `Someday` } ).getByText( `Water the plants` ) ).toBeVisible()
    await expect.poll( async () => ( await use( `get_triage` ) ).timezone ).toBe( await page.evaluate( () => new Intl.DateTimeFormat().resolvedOptions().timeZone ) )
    const { today, tasks: [ first ] } = await use( `get_triage` )
    expect( first ).toMatchObject( { id: plants.id, notes: `All of them` } )
    await use( `add_project`, { path: `Home/Garden` } )
    await use( `update_task`, { id: plants.id, scheduled: today, project: `Home/Garden`, labels: [ `green` ] } )
    await expect( page.getByRole( `region`, { name: `Today` } ).getByText( `Water the plants` ) ).toBeVisible()
    expect( ( await use( `get_horizons`, { lane: `today` } ) ).lanes[ 0 ].tasks[ 0 ] ).toMatchObject( { title: `Water the plants`, project: `Home/Garden`, labels: [ `green` ] } )
    expect( ( await use( `get_project`, { project: `Home` } ) ).total ).toBe( 1 )
    await page.getByRole( `region`, { name: `Today` } ).getByRole( `checkbox`, { name: /Water the plants/ } ).click()
    await expect.poll( async () => ( await use( `list_completed` ) ).tasks[ 0 ]?.title ).toBe( `Water the plants` )
    await use( `reopen_task`, { id: plants.id } )
    await expect( page.getByRole( `region`, { name: `Today` } ).getByText( `Water the plants` ) ).toBeVisible()
    await use( `delete_task`, { id: plants.id } )
    await expect( page.getByRole( `region`, { name: `Today` } ).getByText( `Water the plants` ) ).toHaveCount( 0 )

    // Its token opens nothing else
    const headers = { authorization: `Bearer ${ tokens.access_token }` }
    for( const path of [ `/api/devices`, `/api/keys`, `/api/snapshots`, `/sync` ] ) expect( ( await call( path, { headers } ) ).status, path ).toBe( 401 )
    expect( ( await post_json( call, `/api/v1/tasks`, { title: `x` }, headers ) ).status ).toBe( 401 )

    // An hour later: a fresh token without asking again
    const refreshed = await ( await post_form( call, `/oauth/token`, { grant_type: `refresh_token`, client_id, refresh_token: tokens.refresh_token } ) ).json()
    await ( await mcp_client( call, refreshed.access_token ) ).callTool( { name: `add_task`, arguments: { title: `Still connected` } } )

    // Connected a second time: still one row, and disconnecting means both
    await page.goto( url )
    const second = await sent_back( page, () => page.getByRole( `button`, { name: `Allow` } ).click() )

    // Disconnected in Settings: every token is dead at once
    page.on( `dialog`, dialog => dialog.accept() )
    await page.goto( `/settings` )
    await expect( page.locator( `[data-app="Chat Example"]` ) ).toHaveCount( 1 )
    await expect( page.locator( `[data-app="Chat Example"]` ) ).toContainText( `chat.example.com` )
    await page.getByRole( `button`, { name: `Disconnect Chat Example` } ).click()
    await expect( page.locator( `[data-app="Chat Example"]` ) ).toHaveCount( 0 )
    expect( ( await call( `/mcp`, { method: `POST`, headers: { authorization: `Bearer ${ refreshed.access_token }` } } ) ).status ).toBe( 401 )
    expect( ( await post_form( call, `/oauth/token`, { grant_type: `refresh_token`, client_id, refresh_token: refreshed.refresh_token } ) ).status ).toBe( 400 )
    expect( ( await post_form( call, `/oauth/token`, { ...exchange, code: second.get( `code` ), code_verifier: verifier } ) ).status ).toBe( 400 )
} )

test( `an email link opened in another tab carries the waiting app on`, async ( { browser } ) => {

    const id = tenant()
    const { context, page } = await device( browser, id )
    const email = new_email()
    const { url } = await app_request( outside( id ) )
    await page.goto( url )
    await page.getByLabel( `Email`, { exact: true } ).fill( email )
    await page.getByRole( `button`, { name: `Email me a link` } ).click()
    await expect( page.getByText( `Sent to ${ email }` ) ).toBeVisible()

    const other = await context.newPage()
    await other.goto( ( await mail( page, email ) ).link )
    await expect( page.getByRole( `heading`, { name: `Connect Chat Example?` } ) ).toBeVisible()
} )

test( `saying no tells the app so; a request that doesn't add up goes nowhere`, async ( { browser } ) => {

    const id = tenant()
    const call = outside( id )
    const { page } = await device( browser, id )
    await sign_in_by_code( page, new_email() )

    // Another address than the app registered, or no PKCE
    for( const wrong of [ { redirect_uri: `https://evil.example/` }, { code_challenge: `` }, { client_id: `nobody` } ] ) {
        await page.goto( ( await app_request( call, wrong ) ).url )
        await expect( page.getByRole( `heading`, { name: `Can't connect this app` } ) ).toBeVisible()
        await expect( page.getByRole( `button`, { name: `Allow` } ) ).toHaveCount( 0 )
    }

    // Another site can't answer for the user
    const { url } = await app_request( call )
    const cookie = ( await page.context().cookies() ).map( ( { name, value } ) => `${ name }=${ value }` ).join( `; ` )
    const forged = await post_json( call, `/api/authorize`, { query: url.split( `?` )[ 1 ], allow: true }, { cookie, origin: `https://evil.example` } )
    expect( forged.status ).toBe( 403 )

    await page.goto( url )
    const back = await sent_back( page, () => page.getByRole( `button`, { name: `Cancel` } ).click() )
    expect( Object.fromEntries( back ) ).toEqual( { error: `access_denied`, state: `st4te`, iss: BASE } )
} )

test( `an API key also works as an MCP token, for everything`, async ( { browser, browserName } ) => {

    test.skip( browserName !== `chromium`, `no browser involved: once is enough` )
    const id = tenant()
    const { page } = await device( browser, id )
    await sign_in_by_code( page, new_email() )
    const client = await mcp_client( outside( id ), await make_key( page, `Claude Code` ) )
    await client.callTool( { name: `add_task`, arguments: { title: `From an agent` } } )
    expect( ( await client.callTool( { name: `search_tasks`, arguments: { query: `agent` } } ) ).content[ 0 ].text ).toContain( `From an agent` )
    await page.goto( `/triage` )
    await expect( page.getByRole( `article` ).filter( { hasText: `From an agent` } ) ).toBeVisible()
} )

test( `Settings says when it can't load what's connected, and still shows the rest`, async ( { browser } ) => {

    const { page } = await device( browser, tenant() )
    await sign_in_by_code( page, new_email() )
    await make_key( page, `Shortcuts` )

    // Failed in the page itself: a route doesn't see requests that pass through the service worker in WebKit
    await page.addInitScript( () => {
        const real_fetch = window.fetch
        window.apps_down = true
        window.fetch = ( path, ...rest ) => window.apps_down && path === `/api/apps` ? Promise.reject( new TypeError( `down` ) ) : real_fetch( path, ...rest )
    } )
    await page.reload()
    await expect( page.getByText( `Couldn't load your connections` ) ).toBeVisible()
    await expect( page.locator( `[data-key="Shortcuts"]` ) ).toBeVisible()

    await page.evaluate( () => window.apps_down = false )
    await page.getByRole( `button`, { name: `Try again` } ).click()
    await expect( page.getByText( `Couldn't load your connections` ) ).toHaveCount( 0 )
} )
