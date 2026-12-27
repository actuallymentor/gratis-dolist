// Incremental persister for a MergeableStore, one record per row (spike A, spikes/sync/RESULTS.md).
// Stock TinyBase persisters rewrite the whole mergeable tree per save (~230 ms at 10k); this one only touches changed rows.
// Where records live is the backend's business (idb.js, sqlite.js); this file decides what is read and written, and when.
//
// Records:  ( table_id, row_id ) → { c: { cell_id: [ value, hlc, hash ] }, h: row_hash }
//           value_id             → [ value, hlc, hash ]
// A deleted cell keeps its stamp with value `undefined`: backends must store it as exactly that (null is a real value).
//
// Hashes are persisted so load hands TinyBase hashed MergeableContent, the fast
// setMergeableContent path (unhashed MergeableChanges load ~3x slower).

import { createCustomPersister } from 'tinybase/persisters'
import { getCellHash, getRowHash, getTableHash, getTablesHash, getValuesHash } from 'tinybase'

const MERGEABLE_STORE_ONLY = 2

const map_values = ( obj, fn ) => Object.fromEntries( Object.entries( obj ).map( ( [ key, value ] ) => [ key, fn( value, key ) ] ) )
const hashes_of = stamps => map_values( stamps, ( [ , , hash ] ) => hash )

const stamped = ( [ value, hlc ] ) => [ value, hlc, getCellHash( value, hlc ) ]

/**
 * A stored row with changed cells merged in, newest stamp per cell wins.
 * @param {{ c: Object }|undefined} record - what's stored now
 * @param {Object} cell_stamps - cell_id → [ value, hlc ]
 * @returns {{ c: Object, h: number }} the record to store
 */
export const merge_record = ( record, cell_stamps ) => {
    const cells = { ...record?.c }
    Object.entries( cell_stamps ).forEach( ( [ cell_id, stamp ] ) => {
        if( !cells[ cell_id ] || stamp[ 1 ] > cells[ cell_id ][ 1 ] ) cells[ cell_id ] = stamped( stamp )
    } )
    return { c: cells, h: getRowHash( hashes_of( cells ) ) }
}

// Rejects with the original error, but lets `on_error` see it first (TinyBase swallows persister errors)
const reporting = ( action, on_error ) => async ( ...args ) => {
    try {
        return await action( ...args )
    } catch ( error ) {
        on_error( error )
        throw error
    }
}

/**
 * Creates the persister. Use `load()` then `startAutoSave()`, never `startAutoPersisting()`.
 * @param {Object} store - MergeableStore
 * @param {Object} backend
 * @param {() => Promise<{ rows: Array, values: Array }>} backend.read - everything: rows as [ table_id, row_id, record ], values as [ value_id, stamp ]
 * @param {( changes: { rows: Array, values: Array } ) => Promise<void>} backend.write - rows as [ table_id, row_id, cell_stamps ], to be
 *   merged into what's stored (merge_record), values as [ value_id, stamp ]. One transaction; resolves once it's on disk
 * @param {() => Promise<void>} backend.close
 * @param {Object} [options]
 * @param {Function} [options.on_ignored_error]
 * @param {Function} [options.on_save_error] - called with each failed write (quota, aborted tx, ...)
 * @returns {{ persister: Object, close: Function, load_error: Function, needs_repair: Function }} close() closes the
 *   backend after persister.destroy(); load_error() returns the error of the last failed load, or null;
 *   needs_repair() is true after a failed write until a save succeeds
 */
export const create_row_persister = ( store, backend, { on_ignored_error, on_save_error = () => {} } = {} ) => {

    // startAutoSave() always starts with a full save. Right after loading into an empty
    // store memory == disk, so that rewrite (~1 s at 4x CPU for 10k tasks) is skipped.
    let just_loaded = false

    let last_load_error = null

    // A failed write lost its changes; the next save rewrites everything (merged, never cleared) to repair disk
    let repair_pending = false

    // Full read → hashed MergeableContent
    const get_persisted = async () => {

        const { rows, values } = await backend.read()
        last_load_error = null
        if( !rows.length && !values.length ) return undefined
        just_loaded = store.getRowCount( `tasks` ) === 0

        // table_id → { row_id: [ cells, '', row_hash ] }
        const tables = {}
        rows.forEach( ( [ table_id, row_id, { c, h } ] ) => {
            tables[ table_id ] ??= {}
            tables[ table_id ][ row_id ] = [ c, ``, h ]
        } )
        const table_stamps = map_values( tables, table_rows => [ table_rows, ``, getTableHash( hashes_of( table_rows ) ) ] )
        const value_stamps = Object.fromEntries( values )

        return [
            [ table_stamps, ``, getTablesHash( hashes_of( table_stamps ) ) ],
            [ value_stamps, ``, getValuesHash( hashes_of( value_stamps ) ) ],
        ]
    }

    const set_persisted = async ( get_content, changes ) => {

        // Nothing changed since load, skip the full rewrite
        const unchanged = !changes && just_loaded
        just_loaded = false
        if( unchanged ) return

        // Incremental: unhashed [ value, hlc ] stamps of touched cells only. Full save or repair (disk may miss rows a
        // failed write dropped): everything, still merged cell by cell, never cleared. Disk may hold rows this window's
        // memory hasn't seen (another tab's commit not yet broadcast, a failed read); clearing would delete them.
        // An empty store then writes nothing.
        const repairing = repair_pending
        const [ [ tables ], [ values ] ] = changes && !repairing ? changes : get_content()

        await backend.write( {
            rows: Object.entries( tables ).flatMap( ( [ table_id, [ table_rows ] ] ) => Object.entries( table_rows ).map( ( [ row_id, [ cells ] ] ) => [ table_id, row_id, cells ] ) ),
            values: Object.entries( values ).map( ( [ value_id, stamp ] ) => [ value_id, stamped( stamp ) ] ),
        } )
        if( repairing ) repair_pending = false
    }

    // Remember load failures and report save failures before TinyBase swallows them
    const load = reporting( get_persisted, error => {
        last_load_error = error
    } )
    const save = reporting( set_persisted, error => {
        repair_pending = true
        on_save_error( error )
    } )

    // No polling for outside changes: the BroadcastChannel synchronizer covers tabs, native has one window
    const persister = createCustomPersister( store, load, save, () => null, () => {}, on_ignored_error, MERGEABLE_STORE_ONLY )
    return { persister, close: backend.close, load_error: () => last_load_error, needs_repair: () => repair_pending }
}
