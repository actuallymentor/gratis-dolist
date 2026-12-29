import { AuthorizationError, CimdFetchError, OAuthAuthorizationServer, authorizationErrorRedirect } from '@cloudflare/workers-oauth-provider'
import { auth_of } from './stubs.js'

// OAuth 2.1 for AI apps (ChatGPT and its dots, Claude): how they get a token for /mcp. Cloudflare's library does the
// protocol; we do sign-in, the consent page (/authorize in the web app) and storage (the Auth DO instead of KV, so
// nothing extra to provision, and a revoked app is out at once)

// Reading and changing everything. Until 2026-12-29 apps could only add: connections from then keep just that, because
// that's what their user agreed to. New ones carry both, for apps that still ask for the old one
export const SCOPE = `tasks`
export const ADD_SCOPE = `tasks:add`

// Unused this long = disconnected. Every refresh starts it again
const IDLE_SECONDS = 365 * 86_400

// Apps whose own document (see below) is kept for a day, in case their site is down
const KEEP_COPY_OF = [ `chatgpt.com`, `claude.ai` ]

// The one protected resource: tokens are bound to exactly this URL
export const resource_of = env => `${ env.ORIGIN }/mcp`

// Cloudflare KV's interface over the Auth DO: exactly the calls the library makes
const storage_of = auth => ( {
    get: async ( key, { type } = {} ) => {
        const value = await auth.kv_get( key )
        return value !== null && type === `json` ? JSON.parse( value ) : value
    },
    put: ( key, value, { expiration, expirationTtl, metadata } = {} ) =>
        auth.kv_put( key, value, expiration ?? ( expirationTtl ? Math.floor( Date.now() / 1000 ) + expirationTtl : null ), metadata ?? null ),
    delete: key => auth.kv_delete( key ),
    list: options => auth.kv_list( options ),
} )

// One per origin, kept between requests: it remembers the apps' signing keys. Storage comes in per call
const servers = new Map()
const server_of = origin => {
    if( !servers.has( origin ) ) servers.set( origin, new OAuthAuthorizationServer( {
        issuer: origin,
        resources: [ `${ origin }/mcp` ],
        authorizeEndpoint: `/authorize`,
        tokenEndpoint: `/oauth/token`,
        clientRegistrationEndpoint: `/oauth/register`, // counted and size-limited in public.js
        scopesSupported: [ SCOPE, ADD_SCOPE, `offline_access` ],
        refreshTokenTTL: IDLE_SECONDS,
        refreshTokenIdleTTL: IDLE_SECONDS,

        // Only renewed past its half: twice as long outlives every connection. Unused ones go sooner (auth.js may_register)
        clientRegistrationTTL: 2 * IDLE_SECONDS,

        // ChatGPT and Claude name themselves by URL, a document they host. Others register first
        clientIdMetadataDocumentEnabled: true,
        clientIdMetadataDocumentFallback: { eligible: url => KEEP_COPY_OF.includes( new URL( url ).hostname ) },
    } ) )
    return servers.get( origin )
}

/**
 * The authorization server on this request's storage.
 * @param {Object} c - Hono context
 * @returns {{ handle: Function, validate: Function, api: Object }} protocol endpoints, token check, consent + grants
 */
export const oauth_of = c => {
    const env = { OAUTH_KV: storage_of( auth_of( c ) ) }
    const server = server_of( c.env.ORIGIN )
    return {
        handle: request => server.fetch( request, env, c.executionCtx ),
        validate: token => server.validateToken( resource_of( c.env ), token, env ),
        api: server.getOAuthApi( env ),
    }
}

/**
 * Reads an app's request to connect (the query it opened /authorize with), then does something with it. A request we
 * can't use, or an app we can't look up, is a 400 with the reason.
 * @param {Object} c - Hono context
 * @param {string} query
 * @param {( api: Object, request: Object, consent: Object ) => Promise<Object>} action - gives the JSON reply
 */
const with_request = async ( c, query, action ) => {
    const { api } = oauth_of( c )
    try {
        const request = await api.parseAuthRequest( new Request( `${ c.env.ORIGIN }/authorize?${ query }` ) )
        return c.json( await action( api, request, await api.describeConsent( request ) ) )
    } catch ( error ) {
        if( error instanceof AuthorizationError ) return c.json( { error: `This app sent a request Dolist can't use: ${ error.description ?? error.message }` }, 400 )
        if( error instanceof CimdFetchError ) return c.json( { error: `Couldn't check which app this is. Try again in a moment.` }, 503 )
        throw error
    }
}

/**
 * Hono handler: who is asking, for the consent page.
 */
export const describe_request = c => with_request( c, new URL( c.req.url ).search.slice( 1 ),
    ( api, request, { clientName: name, clientDomain: domain, redirectHost: returns_to, redirectIsLoopback: on_this_device } ) => ( { name, domain, returns_to, on_this_device } ) )

/**
 * Hono handler: the user's answer. Replies with where to send the browser: back to the app, with a code or a refusal.
 */
export const answer_request = async c => {

    const { query, allow, user_id, full_access } = await c.req.json().catch( () => ( {} ) )

    // Another tab may have switched accounts since the page named one
    const { owner_id } = c.get( `session` )
    if( user_id !== owner_id ) return c.json( { error: `You're signed in to another account now. Reload this page.` }, 409 )

    // A page from before full access (cached, or open since) promised the app can't see tasks: that's not a yes to this
    if( allow === true && full_access !== true ) return c.json( { error: `Dolist was updated. Reload this page to see what this app asks for.` }, 409 )

    return with_request( c, String( query ?? `` ), async ( api, request, consent ) => {

        if( allow !== true ) return { redirect_to: authorizationErrorRedirect( request, `access_denied` ) }

        const { redirectTo } = await api.completeAuthorization( {
            request,
            userId: owner_id,
            metadata: { name: consent.clientName, returns_to: consent.redirectHost },
            scope: [ SCOPE, ADD_SCOPE, ...request.scope.filter( scope => scope === `offline_access` ) ],
            props: {},

            // Connecting again and giving up halfway must not cut off the connection that works
            revokeExistingGrants: false,
        } )
        return { redirect_to: redirectTo }
    } )
}

// Every connection of a user, newest first
const grants_of = async ( api, owner_id, cursor ) => {
    const { items, cursor: next } = await api.listUserGrants( owner_id, { cursor } )
    const grants = next ? [ ...items, ...await grants_of( api, owner_id, next ) ] : items
    return grants.sort( ( a, b ) => b.createdAt - a.createdAt )
}

/**
 * Hono handler: the user's connected apps, newest first. An app connected twice (two ChatGPT accounts, or connected
 * again) is one row, so disconnecting it always means all of it. Allowed but never picked up by the app = not connected
 * (no `expiresAt` yet); disconnecting ends those too.
 */
export const list_apps = async c => {
    const grants = ( await grants_of( oauth_of( c ).api, c.get( `session` ).owner_id ) ).filter( ( { expiresAt } ) => expiresAt )
    const newest = grants.filter( ( { clientId }, index ) => grants.findIndex( other => other.clientId === clientId ) === index )
    return c.json( newest.map( ( { clientId: id, metadata, createdAt, scope } ) => ( { id, ...metadata, created: createdAt * 1000, full: scope.includes( SCOPE ) } ) ) )
}

/**
 * Hono handler: disconnects an app (`?id=`), its tokens included.
 */
export const remove_app = async c => {
    const { owner_id } = c.get( `session` )
    const { api } = oauth_of( c )
    const grants = await grants_of( api, owner_id )
    await Promise.all( grants.filter( ( { clientId } ) => clientId === c.req.query( `id` ) ).map( ( { id } ) => api.revokeGrant( id, owner_id ) ) )
    return c.json( { ok: true } )
}
