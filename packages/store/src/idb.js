// Browser storage: IndexedDB records for row_persister.js

import { create_row_persister, merge_record } from './row_persister.js'

const ROWS = `rows`   // [ table_id, row_id ] → record
const VALS = `values` // [ '', value_id ] → stamp

// Promise wrappers around IDB's event style
const open_db = name => new Promise( ( resolve, reject ) => {
    const req = indexedDB.open( name, 1 )
    req.onupgradeneeded = () => {
        req.result.createObjectStore( ROWS )
        req.result.createObjectStore( VALS )
    }
    req.onsuccess = () => resolve( req.result )
    req.onerror = () => reject( req.error )
} )

const tx_done = tx => new Promise( ( resolve, reject ) => {
    tx.oncomplete = resolve
    tx.onerror = tx.onabort = () => reject( tx.error )
} )

const request = req => new Promise( ( resolve, reject ) => {
    req.onsuccess = () => resolve( req.result )
    req.onerror = () => reject( req.error )
} )

/**
 * Persists a store in IndexedDB.
 * @param {Object} store - MergeableStore
 * @param {string} name - database name
 * @param {Object} [options] - see create_row_persister, plus:
 * @param {string} [options.durability] - `strict` fsyncs each commit (survives power loss, ~1 ms)
 * @returns {ReturnType<typeof create_row_persister>}
 */
export const create_idb_persister = ( store, name, { durability = `strict`, ...options } = {} ) => {

    const db_promise = open_db( name )

    const read = async () => {
        const db = await db_promise
        const tx = db.transaction( [ ROWS, VALS ] )
        const [ keys, records, value_keys, stamps ] = await Promise.all( [
            request( tx.objectStore( ROWS ).getAllKeys() ),
            request( tx.objectStore( ROWS ).getAll() ),
            request( tx.objectStore( VALS ).getAllKeys() ),
            request( tx.objectStore( VALS ).getAll() ),
        ] )
        return {
            rows: keys.map( ( [ table_id, row_id ], i ) => [ table_id, row_id, records[ i ] ] ),
            values: value_keys.map( ( [ , value_id ], i ) => [ value_id, stamps[ i ] ] ),
        }
    }

    const write = async ( { rows, values } ) => {
        const db = await db_promise
        const tx = db.transaction( [ ROWS, VALS ], `readwrite`, { durability } )
        const row_store = tx.objectStore( ROWS )

        // Read-modify-write inside the same tx
        rows.forEach( ( [ table_id, row_id, cell_stamps ] ) => {
            const key = [ table_id, row_id ]
            const req = row_store.get( key )
            req.onsuccess = () => row_store.put( merge_record( req.result, cell_stamps ), key )
        } )
        values.forEach( ( [ value_id, stamp ] ) => tx.objectStore( VALS ).put( stamp, [ ``, value_id ] ) )

        await tx_done( tx )
    }

    const close = async () => ( await db_promise.catch( () => null ) )?.close()

    return create_row_persister( store, { read, write, close }, options )
}
