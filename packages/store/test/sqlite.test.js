import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { add_task, create_dolist_store, get_tasks, import_json, update_task } from '../src/index.js'
import { sqlite_persister } from '../src/sqlite.js'

// The phones' storage, on Node's own SQLite behind expo-sqlite's async API (same engine, real files)

const dir = mkdtempSync( join( tmpdir(), `dolist-sqlite-` ) )
const open = []
let counter = 0

// `fail( sql )` may throw, to break a chosen statement
const connect = ( fail = () => {}, log = [] ) => async file => {
    const db = new DatabaseSync( join( dir, file ) )
    const run = ( sql, action ) => {
        log.push( sql )
        fail( sql )
        return action()
    }
    return {
        execAsync: async sql => run( sql, () => db.exec( sql ) ),
        getAllAsync: async ( sql, ...params ) => run( sql, () => db.prepare( sql ).all( ...params ) ),
        runAsync: async ( sql, ...params ) => run( sql, () => db.prepare( sql ).run( ...params ) ),
        closeAsync: async () => db.close(),
        withTransactionAsync: async action => {
            db.exec( `BEGIN` )
            try {
                await action()
                db.exec( `COMMIT` )
            } catch ( error ) {
                db.exec( `ROLLBACK` )
                throw error
            }
        },
    }
}

const start = ( name, ...connection ) => {
    const handle = create_dolist_store( { name, tabs: false, create_persister: sqlite_persister( connect( ...connection ) ) } )
    open.push( handle )
    return handle
}
const boot = async ( ...options ) => {
    const handle = start( ...options )
    await handle.ready
    return handle
}

afterEach( () => Promise.all( open.splice( 0 ).map( handle => handle.destroy() ) ) )
afterAll( () => rmSync( dir, { recursive: true, force: true } ) )

describe( `SQLite persistence`, () => {

    it( `reloads the exact same content, hashes included, deleted cells too`, async () => {
        const name = `db${ counter++ }`
        const first = await boot( name )
        const id = add_task( first.store, { title: `Durable “quotes” 🎉`, scheduled: `2026-12-27`, labels: [ `x` ], priority: 2 } )
        update_task( first.store, id, { scheduled: null } )
        first.store.setValue( `flag`, true )
        await first.flush()
        const content = first.store.getMergeableContent()
        await first.destroy()

        const second = await boot( name )
        expect( second.store.getMergeableContent() ).toEqual( content )
        expect( get_tasks( second.store ) ).toMatchObject( [ { id, title: `Durable “quotes” 🎉`, labels: [ `x` ], priority: 2 } ] )
        expect( second.store.hasCell( `tasks`, id, `scheduled` ) ).toBe( false )
    } )

    it( `writes only the touched row per edit, durably`, async () => {
        const log = []
        const { store, flush } = await boot( `db${ counter++ }`, undefined, log )
        await import_json( store, { app: `dolist`, schema: 1, tables: { tasks: Object.fromEntries( Array.from( { length: 2_500 }, ( _, i ) => [ `t${ i }`, { title: `T${ i }` } ] ) ) } } )
        await flush()
        expect( log[ 0 ] ).toContain( `synchronous = FULL` )

        log.length = 0
        update_task( store, `t500`, { title: `edited` } )
        await flush()
        expect( log.filter( sql => sql.startsWith( `INSERT` ) ) ).toHaveLength( 1 )
    } )

    it( `imports more rows than one chunk and reloads them all`, async () => {
        const name = `db${ counter++ }`
        const first = await boot( name )
        await import_json( first.store, { app: `dolist`, schema: 1, tables: { tasks: Object.fromEntries( Array.from( { length: 2_500 }, ( _, i ) => [ `t${ i }`, { title: `T${ i }` } ] ) ) } } )
        await first.destroy()
        const second = await boot( name )
        expect( second.store.getRowCount( `tasks` ) ).toBe( 2_500 )
        expect( second.store.getCell( `tasks`, `t2499`, `title` ) ).toBe( `T2499` )
    } )

    it( `a failed load rejects ready and never saves over disk`, async () => {
        const name = `db${ counter++ }`
        const first = await boot( name )
        const id = add_task( first.store, { title: `Precious` } )
        await first.destroy()

        const broken = start( name, sql => {
            if( sql.startsWith( `SELECT` ) ) throw new Error( `disk I/O error` )
        } )
        await expect( broken.ready ).rejects.toThrow( /Could not read local data.*disk I\/O/ )
        add_task( broken.store, { title: `Not saved` } )
        await broken.destroy()

        const healthy = await boot( name )
        expect( get_tasks( healthy.store ).map( task => task.id ) ).toEqual( [ id ] )
    } )

    it( `a database that won't open rejects ready`, async () => {
        const broken = start( `db${ counter++ }`, () => {
            throw new Error( `not a database` )
        } )
        await expect( broken.ready ).rejects.toThrow( /not a database/ )
    } )

    it( `a failed save rejects flush, rolls back, and the next one repairs it`, async () => {
        const name = `db${ counter++ }`
        let full = false
        const { store, flush, destroy } = await boot( name, sql => {
            if( full && sql.startsWith( `INSERT` ) ) throw new Error( `database or disk is full` )
        } )
        full = true
        const id = add_task( store, { title: `Lost title`, notes: `and notes` } )
        await expect( flush() ).rejects.toThrow( /failed: database or disk is full/ )

        full = false
        update_task( store, id, { notes: `edited` } )
        await flush()
        await destroy()
        const reopened = await boot( name )
        expect( reopened.store.getRow( `tasks`, id ) ).toMatchObject( { title: `Lost title`, notes: `edited` } )
    } )
} )
