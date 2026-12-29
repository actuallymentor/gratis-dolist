import { createMergeableStore } from 'tinybase'
import { createDurableObjectSqlStoragePersister } from 'tinybase/persisters/persister-durable-object-sql-storage'
import { WsServerDurableObject } from 'tinybase/synchronizers/synchronizer-ws-server-durable-object'
import { add_task, export_json } from '@dolist/store'
import { sha256 } from './codes.js'
import { TOOLS, ToolError, context_of, words_of } from './tools.js'

// Internal header the Worker sets after authenticating; clients can't reach the DO directly
export const SESSION_HEADER = `x-dolist-session`

// Clients fragment at 256 KB (see packages/store sync), so anything near 1 MB is abuse
export const FRAGMENT_SIZE = 256 * 1024
const MAX_MESSAGE = 1024 * 1024

// Backups live beside the store in this DO's SQLite: 30 kept, chunked under SQLite's 2 MB value cap
const KEEP_SNAPSHOTS = 30
const CHUNK = 1024 * 1024

// Tasks other services may add, per API key or app: a leaked key or a runaway script can't flood the list
const ADDS_PER_MINUTE = 60
const ADDS_PER_DAY = 1_000
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

// Persister status: nothing left to save
const IDLE = 0

// Close code the client reads as "this device was signed out"
export const REVOKED = 4401

/**
 * One owner's synced store: TinyBase WsServerDurableObject in hub mode (authorize is overridden),
 * fragmented SQLite (one SQL row per TinyBase row).
 */
export class Sync extends WsServerDurableObject {

    createPersister() {
        // Same as clients: no skew guard, so a fast device's edits converge instead of vanishing
        this.store = createMergeableStore( undefined, undefined, Infinity )
        this.save_errors = 0
        this.persister = createDurableObjectSqlStoragePersister( this.store, this.ctx.storage.sql, { mode: `fragmented` }, undefined, error => {
            this.save_errors++
            this.onIgnoredError( error )
        } )
        return this.persister
    }

    getFragmentSize() {
        return FRAGMENT_SIZE
    }

    // TinyBase drops a message whose fragments take longer than this (default 1 s): too tight for phones
    getRequestTimeoutSeconds() {
        return 30
    }

    // Each socket remembers its session so revoke can find it. Revoked sessions stay fenced out,
    // so an upgrade the Worker authenticated just before a revoke can't slip in after it
    async authorize( path_id, request ) {
        const session = request.headers.get( SESSION_HEADER )
        if( !session || await this.ctx.storage.get( `revoked:${ session }` ) ) return undefined
        return { context: { session } }
    }

    webSocketMessage( client, message ) {
        const size = typeof message === `string` ? message.length : message.byteLength
        if( size > MAX_MESSAGE ) return client.close( 1009, `Message too big` )
        return super.webSocketMessage( client, message )
    }

    onIgnoredError( error ) {
        console.warn( `sync:`, error?.message ?? error )
    }

    // ── RPC ──────────────────────────────────────────────────────────────────

    /**
     * Closes every socket opened by a session.
     * @param {string} session_id
     * @returns {number} sockets closed
     */
    async revoke( session_id ) {
        await this.ctx.storage.put( `revoked:${ session_id }`, Date.now() )
        const sockets = this.ctx.getWebSockets().filter( socket => socket.deserializeAttachment()?.context?.session === session_id )
        sockets.forEach( socket => socket.close( REVOKED, `Signed out` ) )
        return sockets.length
    }

    /**
     * Adds a task from outside (public.js). Open devices get it at once, like any synced change.
     * @param {{ title: string, notes?: string }} task
     * @param {{ source: string, retry_key?: string }} from - which key or app; the same retry key again is the same task,
     *   also when it's been finished or deleted since
     * @returns {Promise<{ id: string, repeated: boolean }|{ limited: true }>} never what the task says now: callers may only
     *   add. Rejects when it couldn't be saved
     */
    async add_task( task, { source, retry_key } ) {

        const id = retry_key ? `api-${ ( await sha256( `${ source } ${ retry_key }` ) ).slice( 0, 32 ) }` : undefined
        if( id && this.store.hasRow( `tasks`, id ) ) {
            await this.saved()
            return { id, repeated: true }
        }
        if( !this.may_add( source ) ) return { limited: true }

        // Its words stay text when the user edits the title later (literal_mask)
        const added = await this.write( () => add_task( this.store, { ...task, id, literal_mask: words_of( task.title ) } ) )
        return { id: added, repeated: false }
    }

    /**
     * Runs one of an AI app's tools (tools.js) on this user's tasks.
     * @param {string} name
     * @param {Object} input - checked against the tool's schema
     * @param {{ source: string, origin: string }} caller - which key or app
     * @returns {Promise<{ reply: Object }|{ refused: string }>} refused = tell the agent why. Rejects when it couldn't be saved
     */
    async run_tool( name, input, { source, origin } ) {
        const { run, write, adds } = TOOLS[ name ]
        const act = () => run( this.store, input, context_of( this.store, input, origin ) )
        try {
            if( adds && !this.may_add( source ) ) return { refused: `Too many added at once, try again later` }
            return { reply: write ? await this.write( act ) : act() }
        } catch ( error ) {
            if( error instanceof ToolError ) return { refused: error.message }
            throw error
        }
    }

    // Changes the store, and answers only once that's on disk
    async write( change ) {
        const errors = this.save_errors
        const result = change()
        await this.saved()

        // Failed: start over from what is on disk (this call rejects), or a retry would find it in memory and call it saved
        if( this.save_errors > errors ) this.ctx.abort( `Couldn't save a change` )
        return result
    }

    may_add( source ) {
        const { sql } = this.ctx.storage
        const now = Date.now()
        sql.exec( `CREATE TABLE IF NOT EXISTS api_adds ( source TEXT, at INTEGER )` )
        sql.exec( `DELETE FROM api_adds WHERE at < ?`, now - DAY )
        const { minute, day } = sql.exec( `SELECT count( CASE WHEN at > ? THEN 1 END ) AS minute, count(*) AS day FROM api_adds WHERE source = ?`, now - MINUTE, source ).one()
        if( minute >= ADDS_PER_MINUTE || day >= ADDS_PER_DAY ) return false
        sql.exec( `INSERT INTO api_adds VALUES ( ?, ? )`, source, now )
        return true
    }

    // Autosave starts with the change itself, so idle = everything so far is saved
    saved() {
        if( this.persister.getStatus() === IDLE ) return
        return new Promise( resolve => {
            const listener = this.persister.addStatusListener( ( _, status ) => {
                if( status !== IDLE ) return
                this.persister.delListener( listener )
                resolve()
            } )
        } )
    }

    // ── Backups ──────────────────────────────────────────────────────────────

    snapshot_tables() {
        this.ctx.storage.sql.exec( `CREATE TABLE IF NOT EXISTS snapshots ( name TEXT PRIMARY KEY, uploaded INTEGER, size INTEGER )` )
        this.ctx.storage.sql.exec( `CREATE TABLE IF NOT EXISTS snapshot_chunks ( name TEXT, seq INTEGER, data TEXT, PRIMARY KEY ( name, seq ) )` )
        return this.ctx.storage.sql
    }

    /**
     * Saves the whole store as a Dolist export (the format Settings imports) and prunes to the newest 30.
     * @returns {string} the backup's name
     */
    take_snapshot() {
        const sql = this.snapshot_tables()
        const json = export_json( this.store )
        const now = new Date()
        const name = `${ now.toISOString() }.json`

        this.ctx.storage.transactionSync( () => {
            sql.exec( `INSERT OR REPLACE INTO snapshots VALUES ( ?, ?, ? )`, name, now.getTime(), json.length )
            for( let seq = 0; seq * CHUNK < json.length; seq++ ) {
                sql.exec( `INSERT OR REPLACE INTO snapshot_chunks VALUES ( ?, ?, ? )`, name, seq, json.slice( seq * CHUNK, ( seq + 1 ) * CHUNK ) )
            }
            const stale = sql.exec( `SELECT name FROM snapshots ORDER BY name DESC LIMIT -1 OFFSET ?`, KEEP_SNAPSHOTS ).toArray()
            stale.forEach( ( { name } ) => {
                sql.exec( `DELETE FROM snapshots WHERE name = ?`, name )
                sql.exec( `DELETE FROM snapshot_chunks WHERE name = ?`, name )
            } )
        } )
        return name
    }

    /**
     * @returns {{ name: string, uploaded: string, size: number }[]} newest first
     */
    snapshots() {
        return this.snapshot_tables().exec( `SELECT name, uploaded, size FROM snapshots ORDER BY name DESC` ).toArray()
            .map( ( { name, uploaded, size } ) => ( { name, uploaded: new Date( uploaded ).toISOString(), size } ) )
    }

    /**
     * @param {string} name
     * @returns {string|null} the backup's JSON
     */
    read_snapshot( name ) {
        const chunks = this.snapshot_tables().exec( `SELECT data FROM snapshot_chunks WHERE name = ? ORDER BY seq`, name ).toArray()
        return chunks.length ? chunks.map( ( { data } ) => data ).join( `` ) : null
    }

}
