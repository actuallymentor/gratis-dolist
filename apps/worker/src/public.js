import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { OAuthResourceServer } from '@cloudflare/workers-oauth-provider'
import { McpServer, createMcpHandler } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { SCOPE, oauth_of, resource_of } from './oauth.js'
import { KEY_PREFIX } from './codes.js'
import { auth_of, sync_of } from './stubs.js'

// What other services may call: add a task, nothing else. An API key (scripts, automations) or an OAuth token (AI apps)
// never opens the rest of /api or /sync, which only know sessions. No cookies here, so no page can borrow a sign-in

const MAX_TITLE = 500
const MAX_NOTES = 20_000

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

    const title = text( raw_title ).replace( /\s+/g, ` ` )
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
    return key && { owner_id: key.owner_id, source: `key:${ key.id }` }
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

// Tells ChatGPT the tool needs sign-in; it reads this from `_meta`
const securitySchemes = [ { type: `oauth2`, scopes: [ SCOPE ] } ]

const mcp_server = ( env, caller ) => {

    const server = new McpServer( { name: `dolist`, title: `Dolist`, version: `1.0.0`, websiteUrl: env.ORIGIN } )

    server.registerTool( `add_task`, {
        title: `Add task`,
        description: `Adds a task to the user's Dolist, in Triage, where they sort new tasks themselves. Use it when the user asks to add, save or remember something to do. It can't set dates, projects or labels, and can't read or change existing tasks: if the user mentions a date, keep it in the title or notes.`,
        inputSchema: z.object( {
            title: z.string().min( 1 ).max( MAX_TITLE ).describe( `What to do, short, in the user's language. E.g. "Reply to Anna about the contract"` ),
            notes: z.string().max( MAX_NOTES ).nullish().describe( `Details, context or links. Leave out if there are none` ),
        } ),
        outputSchema: z.object( { id: z.string(), title: z.string(), url: z.string() } ),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        _meta: { securitySchemes },
    }, async input => {
        const { task, error } = await capture( env, caller, input )
        if( error ) return { isError: true, content: [ { type: `text`, text: error } ] }
        return { content: [ { type: `text`, text: `Added “${ task.title }” to Triage: ${ task.url }` } ], structuredContent: task }
    } )

    return server
}

// Who is calling: an OAuth token made for this very server, or an API key (apps that let you set a header)
const mcp_caller = c => async ( resource, token ) => {
    const by_key = await key_caller( c, token )
    if( by_key ) return { props: by_key, audience: resource, scope: [ SCOPE ] }
    const grant = await oauth_of( c ).validate( token )
    return grant?.scope.includes( SCOPE ) ? { ...grant, props: { owner_id: grant.userId, source: `app:${ grant.clientId }` } } : null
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
