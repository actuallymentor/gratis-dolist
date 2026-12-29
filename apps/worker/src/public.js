import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { OAuthResourceServer } from '@cloudflare/workers-oauth-provider'
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { ADD_SCOPE, SCOPE, oauth_of, resource_of } from './oauth.js'
import { KEY_PREFIX } from './codes.js'
import { auth_of, sync_of } from './stubs.js'
import { INSTRUCTIONS, MAX_NOTES, MAX_TITLE, TOOLS, clean_title } from './tools.js'

// What other services may call: adding a task (/api/v1/tasks), and for AI apps everything about tasks (/mcp). An API key
// (scripts, automations) or an OAuth token (AI apps) never opens the account: /api and /sync only know sessions. No cookies here, so no page can borrow a sign-in

const text = value => typeof value === `string` ? value.trim() : ``

/**
 * Adds a task to someone's Triage. Text is kept as written, never read as shorthand: it's data from elsewhere, and a
 * date in it would hide the task from Triage.
 * @param {Object} env
 * @param {{ owner_id: string, source: string }} caller - whose tasks, and which key or app (limits count per source)
 * @param {{ title: string, notes?: string }} task
 * @param {string} [retry_key] - same key again = same task
 * @returns {Promise<{ task: { id: string, title?: string, url: string }, repeated: boolean }|{ error: string, status: number }>}
 */
const capture = async ( env, { owner_id, source }, { title: raw_title, notes: raw_notes }, retry_key ) => {

    const title = clean_title( text( raw_title ) )
    const notes = text( raw_notes )
    if( !title ) return { error: `title is required`, status: 400 }
    if( raw_notes != null && typeof raw_notes !== `string` ) return { error: `notes must be text`, status: 400 }
    if( title.length > MAX_TITLE ) return { error: `title is longer than ${ MAX_TITLE } characters, put the rest in notes`, status: 400 }
    if( notes.length > MAX_NOTES ) return { error: `notes are longer than ${ MAX_NOTES } characters`, status: 400 }

    // Not saved, or cut off by a deploy: either way, trying again is right
    const { limited, id, repeated } = await sync_of( env, owner_id ).add_task( { title, notes }, { source, retry_key } ).catch( error => {
        console.error( `add_task:`, error?.message )
        return {}
    } )
    if( limited ) return { error: `Too many tasks at once, try again later`, status: 429 }
    if( !id ) return { error: `Couldn't save the task, try again`, status: 503 }

    // A repeat doesn't echo a title: what was sent now may not be what the first request saved
    const url = `${ env.ORIGIN }/triage?task=${ id }`
    return { task: repeated ? { id, url } : { id, title, url }, repeated }
}

const app = new Hono()

/* ── API ───────────────────────────────────────────────────────────────── */

const bearer_of = c => /^Bearer (\S+)$/i.exec( c.req.header( `authorization` ) ?? `` )?.[ 1 ]
const key_caller = async ( c, token ) => {
    const key = token?.startsWith( KEY_PREFIX ) ? await auth_of( c ).check_key( token ) : null
    return key && { owner_id: key.owner_id, source: `key:${ key.id }`, full: key.full }
}

const too_big = c => c.json( { error: `Request is too big` }, 413 )

app.post( `/api/v1/tasks`, bodyLimit( { maxSize: 200 * 1024, onError: too_big } ), async c => {

    c.header( `Cache-Control`, `no-store` )
    const caller = await key_caller( c, bearer_of( c ) )
    if( !caller ) return c.json( { error: `Unknown API key. Make one in Dolist: Settings, Connections` }, 401, { 'WWW-Authenticate': `Bearer` } )

    const body = await c.req.json().catch( () => null )
    if( !body || typeof body !== `object` ) return c.json( { error: `Send JSON, like { "title": "Call Anna" }` }, 400 )

    const { task, repeated, error, status } = await capture( c.env, caller, body, c.req.header( `idempotency-key` ) )
    if( error ) return c.json( { error }, status )
    return c.json( task, repeated ? 200 : 201 )
} )

/* ── MCP ───────────────────────────────────────────────────────────────── */

// Tells ChatGPT the tools need sign-in; it reads this from `_meta`
const securitySchemes = [ { type: `oauth2`, scopes: [ SCOPE ] } ]

const say = ( value, extra ) => ( { content: [ { type: `text`, text: typeof value === `string` ? value : JSON.stringify( value ) } ], ...extra } )

// Connected when apps could only add: say so, and (ChatGPT) offer to connect again
const RECONNECT = `This connection can only add tasks, with a title and notes. To read and change them, the user has to connect Dolist again: in this app, disconnect Dolist and connect it, or with an API key, make a new one in Dolist (Settings, Connections).`
const reconnect = env => say( RECONNECT, {
    isError: true,
    _meta: { 'mcp/www_authenticate': [ `Bearer resource_metadata="${ env.ORIGIN }/.well-known/oauth-protected-resource/mcp", error="insufficient_scope", error_description="Connect Dolist again to read and change tasks", scope="${ SCOPE }"` ] },
} )

const mcp_server = ( env, { owner_id, source, full } ) => {

    const server = new McpServer( { name: `dolist`, title: `Dolist`, version: `2.0.0`, websiteUrl: env.ORIGIN }, { instructions: full ? INSTRUCTIONS : RECONNECT } )

    Object.entries( TOOLS ).forEach( ( [ name, { title, description, input, write = false, once = false, destructive = false } ] ) => server.registerTool( name, {
        title,
        description,
        inputSchema: z.object( input ),
        annotations: { readOnlyHint: !write, destructiveHint: destructive, idempotentHint: !once, openWorldHint: false },
        _meta: { securitySchemes },
    }, async fields => {

        // Allowed to add, never to look: only a title and notes, since a project or parent would tell what exists
        if( !full ) {
            const { title: added, notes, ...rest } = fields
            if( name !== `add_task` || Object.entries( rest ).some( ( [ field, value ] ) => field !== `timezone` && value != null ) ) return reconnect( env )
            const { task, error } = await capture( env, { owner_id, source }, { title: added, notes } )
            return error ? say( error, { isError: true } ) : say( task, { structuredContent: task } ) // as it was, for apps that remember the old reply
        }

        try {
            const { reply, refused } = await sync_of( env, owner_id ).run_tool( name, fields, { source, origin: env.ORIGIN } )
            return refused ? say( refused, { isError: true } ) : say( reply )
        } catch ( error ) {
            console.error( `${ name }:`, error?.message )
            return say( write ? `Couldn't save that. Check if it's there before trying again` : `Couldn't read that, try again`, { isError: true } )
        }
    } ) )

    return server
}

// Who is calling: an OAuth token made for this very server, or an API key (apps that let you set a header)
const mcp_caller = c => async ( resource, token ) => {
    const by_key = await key_caller( c, token )
    if( by_key ) return { props: by_key, audience: resource, scope: [ by_key.full ? SCOPE : ADD_SCOPE ] }
    const grant = await oauth_of( c ).validate( token )
    const full = grant?.scope.includes( SCOPE )
    return full || grant?.scope.includes( ADD_SCOPE ) ? { ...grant, props: { owner_id: grant.userId, source: `app:${ grant.clientId }`, full } } : null
}

// The library compares full URLs with our public origin; wrangler dev rewrites them, so put it back
const public_request = c => {
    const { pathname, search } = new URL( c.req.url )
    return new Request( `${ c.env.ORIGIN }${ pathname }${ search }`, c.req.raw )
}

const mcp = c => new OAuthResourceServer( {
    resourceMetadata: { resource: resource_of( c.env ), authorization_servers: [ c.env.ORIGIN ], resource_name: `Dolist` },
    requiredScopes: [ SCOPE ],
    validateToken: () => mcp_caller( c ),
    handler: { fetch: ( request, env, { props } ) => createMcpHandler( () => mcp_server( c.env, props ), { maxRequestBodySize: 200 * 1024 } ).fetch( request ) },
} ).fetch( public_request( c ), c.env, c.executionCtx )

app.all( `/mcp`, mcp )
app.all( `/.well-known/oauth-protected-resource/*`, mcp )
app.all( `/.well-known/oauth-protected-resource`, mcp )

// Anyone may register an app: it can do nothing until a user allows it, but each one is kept, next to everyone's accounts
const MAX_REGISTRATION = 4 * 1024
const registration_limit = async ( c, next ) => {
    if( c.req.method !== `POST` || await auth_of( c ).may_register( c.req.header( `cf-connecting-ip` ) ?? `unknown` ) ) return next()
    return c.json( { error: `temporarily_unavailable`, error_description: `Too many registrations, try again in an hour` }, 429 )
}

const oauth = c => oauth_of( c ).handle( public_request( c ) )
app.all( `/.well-known/oauth-authorization-server`, oauth )
app.all( `/oauth/token`, bodyLimit( { maxSize: 32 * 1024, onError: too_big } ), oauth )
app.all( `/oauth/register`, bodyLimit( { maxSize: MAX_REGISTRATION, onError: too_big } ), registration_limit, oauth )

// Other discovery addresses clients try: a real 404, not the web app's page
app.all( `/.well-known/*`, c => c.json( { error: `Not found` }, 404 ) )

export default app
