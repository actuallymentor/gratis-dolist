// Phone storage: SQLite records for row_persister.js. Works on any database with expo-sqlite's async API.

import { create_row_persister, merge_record } from './row_persister.js'

// FULL fsyncs every commit, so an acknowledged change survives power loss (WAL's default, NORMAL, can drop the last ones)
const SETUP = `
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS rows ( t TEXT NOT NULL, r TEXT NOT NULL, record TEXT NOT NULL, PRIMARY KEY ( t, r ) ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS vals ( id TEXT PRIMARY KEY NOT NULL, stamp TEXT NOT NULL ) WITHOUT ROWID;
`

// Set-based statements over one JSON parameter: a 10k-row sync costs a few calls to native, not 20k
const FIND = `SELECT t, r, record FROM rows JOIN json_each( ? ) AS wanted ON t = json_extract( wanted.value, '$[0]' ) AND r = json_extract( wanted.value, '$[1]' )`
const PUT_ROWS = `INSERT OR REPLACE INTO rows SELECT json_extract( value, '$[0]' ), json_extract( value, '$[1]' ), json_extract( value, '$[2]' ) FROM json_each( ? )`
const PUT_VALS = `INSERT OR REPLACE INTO vals SELECT json_extract( value, '$[0]' ), json_extract( value, '$[1]' ) FROM json_each( ? )`
const CHUNK = 1_000

// JSON has no `undefined` (it would come back as null, a different value): a deleted cell's stamp drops the value instead
const pack = ( [ value, hlc, hash ] ) => value === undefined ? [ hlc, hash ] : [ value, hlc, hash ]
const unpack = stamp => stamp.length === 2 ? [ undefined, ...stamp ] : stamp
const map_cells = ( cells, fn ) => Object.fromEntries( Object.entries( cells ).map( ( [ id, stamp ] ) => [ id, fn( stamp ) ] ) )
const encode = ( { c, h } ) => JSON.stringify( { c: map_cells( c, pack ), h } )
const decode = text => {
    const { c, h } = JSON.parse( text )
    return { c: map_cells( c, unpack ), h }
}

const chunks = list => Array.from( { length: Math.ceil( list.length / CHUNK ) }, ( _, i ) => list.slice( i * CHUNK, ( i + 1 ) * CHUNK ) )

/**
 * Persists a store in SQLite. The database must be this persister's own (nothing else may run statements on the connection).
 * @param {() => Promise<Object>} open - opens it: { execAsync, getAllAsync, runAsync, withTransactionAsync, closeAsync }
 * @returns {( store: Object, name: string, options?: Object ) => ReturnType<typeof create_row_persister>} for create_dolist_store
 */
export const sqlite_persister = open => ( store, name, options ) => {

    const boot = async () => {
        const db = await open( `${ name }.db` )
        await db.execAsync( SETUP )
        return db
    }
    const db_promise = boot()
    db_promise.catch( () => {} ) // read() reports it: the store then refuses to start

    const read = async () => {
        const db = await db_promise
        const rows = await db.getAllAsync( `SELECT t, r, record FROM rows` )
        const values = await db.getAllAsync( `SELECT id, stamp FROM vals` )
        return {
            rows: rows.map( ( { t, r, record } ) => [ t, r, decode( record ) ] ),
            values: values.map( ( { id, stamp } ) => [ id, unpack( JSON.parse( stamp ) ) ] ),
        }
    }

    const write = async ( { rows, values } ) => {
        const db = await db_promise
        await db.withTransactionAsync( async () => {
            for( const part of chunks( rows ) ) {
                const found = await db.getAllAsync( FIND, JSON.stringify( part.map( ( [ t, r ] ) => [ t, r ] ) ) )
                const stored = new Map( found.map( ( { t, r, record } ) => [ JSON.stringify( [ t, r ] ), decode( record ) ] ) )
                const merged = part.map( ( [ t, r, cell_stamps ] ) => [ t, r, encode( merge_record( stored.get( JSON.stringify( [ t, r ] ) ), cell_stamps ) ) ] )
                await db.runAsync( PUT_ROWS, JSON.stringify( merged ) )
            }
            if( values.length ) await db.runAsync( PUT_VALS, JSON.stringify( values.map( ( [ id, stamp ] ) => [ id, JSON.stringify( pack( stamp ) ) ] ) ) )
        } )
    }

    // Safe to call twice, like IndexedDB's
    let closing = null
    const close = () => closing ??= db_promise.then( db => db.closeAsync(), () => {} )

    return create_row_persister( store, { read, write, close }, options )
}
