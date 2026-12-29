import { AuthorizationError, CimdFetchError, OAuthAuthorizationServer } from '@cloudflare/workers-oauth-provider'
import { auth_of } from './stubs.js'

// OAuth 2.1 for AI apps (ChatGPT and its dots, Claude): how they get a token for /mcp. Cloudflare's library does the
// protocol; we do sign-in, the consent page (/authorize in the web app) and storage (the Auth DO instead of KV, so
// nothing extra to provision, and a revoked app is out at once)

export const SCOPE = `tasks:add`

// Unused this long = disconnected. Every refresh starts it again
const IDLE_SECONDS = 365 * 86_400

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

/**
 * The authorization server for this request's deployment.
 * @param {Object} c - Hono context
 * @returns {{ handle: Function, validate: Function, api: Object }} protocol endpoints, token check, consent + grants
 */
export const oauth_of = c => {

    const auth = auth_of( c )
    const env = { OAUTH_KV: storage_of( auth ) }

    const server = new OAuthAuthorizationServer( {
        issuer: c.env.ORIGIN,
        resources: [ resource_of( c.env ) ],
        authorizeEndpoint: `/authorize`,
        tokenEndpoint: `/oauth/token`,
        clientRegistrationEndpoint: `/oauth/register`,
        scopesSupported: [ SCOPE, `offline_access` ],
        refreshTokenTTL: IDLE_SECONDS,
        refreshTokenIdleTTL: IDLE_SECONDS,

        // ChatGPT and Claude name themselves by URL (a document they host). Others register first: anyone may, so it's bounded
        clientIdMetadataDocumentEnabled: true,
        clientRegistrationCallback: async () => {
            const allowed = await auth.may_register( c.req.header( `cf-connecting-ip` ) ?? `unknown` )
            if( !allowed ) return { code: `temporarily_unavailable`, description: `Too many registrations, try again in an hour`, status: 429 }
        },
    } )

    return {
        handle: request => server.fetch( request, env, c.executionCtx ),
        validate: token => server.validateToken( resource_of( c.env ), token, env ),
        api: server.getOAuthApi( env ),
    }
}

/**
 * Reads an app's request to connect (the query it opened /authorize with).
 * @param {Object} c - Hono context
 * @param {string} query
 * @returns {Promise<{ request: Object, consent: Object }|{ error: string }>}
 */
const read_request = async ( c, query ) => {
    const { api } = oauth_of( c )
    try {
        const request = await api.parseAuthRequest( new Request( `${ c.env.ORIGIN }/authorize?${ query }` ) )
        return { api, request, consent: await api.describeConsent( request ) }
    } catch ( error ) {
        if( error instanceof AuthorizationError ) return { error: `This app sent a request Dolist can't use: ${ error.description ?? error.message }` }
        if( error instanceof CimdFetchError ) return { error: `Couldn't check which app this is. Try again in a moment.` }
        throw error
    }
}

/**
 * Hono handler: who is asking, for the consent page.
 */
export const describe_request = async c => {
    const { error, consent } = await read_request( c, new URL( c.req.url ).search.slice( 1 ) )
    if( error ) return c.json( { error }, 400 )
    const { clientName: name, clientDomain: domain = null, redirectHost: returns_to, redirectIsLoopback: on_this_device } = consent
    return c.json( { name, domain, returns_to, on_this_device } )
}

/**
 * Hono handler: the user's answer. Replies with where to send the browser: back to the app, with a code or a refusal.
 */
export const answer_request = async c => {

    const { query, allow } = await c.req.json().catch( () => ( {} ) )
    const { error, api, request, consent } = await read_request( c, String( query ?? `` ) )
    if( error ) return c.json( { error }, 400 )

    if( allow !== true ) {
        const back = new URL( request.redirectUri )
        const reply = { error: `access_denied`, state: request.state, iss: request.issuer }
        Object.entries( reply ).forEach( ( [ key, value ] ) => value && back.searchParams.set( key, value ) )
        return c.json( { redirect_to: back.href } )
    }

    const { redirectTo } = await api.completeAuthorization( {
        request,
        userId: c.get( `session` ).owner_id,
        metadata: { name: consent.clientName, returns_to: consent.redirectHost },
        scope: [ SCOPE, ...request.scope.filter( scope => scope === `offline_access` ) ],
        props: {},
    } )
    return c.json( { redirect_to: redirectTo } )
}

/**
 * Hono handler: the user's connected apps, newest first. One still waiting to pick up its first token has no expiry
 * yet and isn't listed.
 */
export const list_apps = async c => {
    const { items } = await oauth_of( c ).api.listUserGrants( c.get( `session` ).owner_id )
    const apps = items.filter( ( { expiresAt } ) => expiresAt )
        .map( ( { id, metadata, createdAt } ) => ( { id, ...metadata, created: createdAt * 1000 } ) )
        .sort( ( a, b ) => b.created - a.created )
    return c.json( apps )
}

/**
 * Hono handler: disconnects one, its tokens included.
 */
export const remove_app = async c => {
    await oauth_of( c ).api.revokeGrant( c.req.param( `id` ), c.get( `session` ).owner_id )
    return c.json( { ok: true } )
}
