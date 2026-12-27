import { createMergeableStore } from 'tinybase'
import { createBroadcastChannelSynchronizer } from 'tinybase/synchronizers/synchronizer-broadcast-channel'
import { create_idb_persister } from './idb.js'
import { migrate } from './schema.js'
import { set_clock } from './clock.js'
import { drop_view } from './view.js'

const IDLE = 0

/**
 * Creates the local-first Dolist store: MergeableStore (so M2 can attach a WsSynchronizer),
 * row-level persistence (IndexedDB, or SQLite on phones) and BroadcastChannel multi-tab sync.
 * @param {Object} [options]
 * @param {string} [options.name] - database name + BroadcastChannel prefix
 * @param {boolean} [options.persist] - false = memory only (tests), no tab sync either
 * @param {Function} [options.create_persister] - storage, see idb.js (default) and sqlite.js
 * @param {boolean} [options.tabs] - mirror other tabs; false where there's only ever one window
 * @param {Function} [options.get_now] - ms clock for HLC stamps and timestamps
 * @returns {{ store: Object, ready: Promise<Object>, persister: Object|null, flush: Function, on_save_error: Function, destroy: Function }}
 *   - ready resolves with the store after load + migration; rejects when storage could not be read
 *     (autosave never starts then, so nothing on disk is touched)
 *   - flush() resolves once queued saves hit disk; rejects if any save since the last flush failed
 *   - on_save_error( cb ) calls cb( error ) on every failed save; returns an unsubscribe function
 */
export const create_dolist_store = ( { name = `dolist`, persist = true, create_persister = create_idb_persister, tabs = true, get_now = Date.now } = {} ) => {

    // No skew guard (Infinity): with it, a device that ever stamped ahead of real time has every later edit
    // silently dropped by peers until the clock catches up. Without it, edits converge (a skewed clock can win
    // a conflict). Single owner, own devices; server time offset (M2) keeps stamps honest anyway
    const store = createMergeableStore( undefined, get_now, Infinity )
    set_clock( store, get_now )

    // Memory only: just migrate
    if( !persist ) {
        migrate( store )
        return { store, ready: Promise.resolve( store ), persister: null, flush: async () => {}, on_save_error: () => () => {}, destroy: async () => drop_view( store ) }
    }

    // Save failures: listeners hear each one, the next flush() reports all of them
    const save_error_listeners = new Set()
    const unreported_errors = []
    const report_save_error = error => {
        unreported_errors.push( error )
        save_error_listeners.forEach( listener => listener( error ) )
    }
    const on_save_error = listener => {
        save_error_listeners.add( listener )
        return () => save_error_listeners.delete( listener )
    }

    const { persister, close, load_error, needs_repair } = create_persister( store, name, { on_save_error: report_save_error } )
    const synchronizer = tabs ? createBroadcastChannelSynchronizer( store, `${ name }:tabs` ) : null

    // load → autosave (skips the initial full save) → migrate (saved incrementally) → join tabs.
    // TinyBase swallows load errors; autosaving a store that failed to load would overwrite disk.
    const boot = async () => {
        await persister.load()
        const error = load_error()
        if( error ) throw new Error( `Could not read local data from "${ name }": ${ error?.message ?? error }`, { cause: error } )
        await persister.startAutoSave()
        migrate( store )
        await synchronizer?.startSync()
        return store
    }
    const ready = boot()

    // Durable ack: autosave flips status to Saving synchronously per transaction, Idle once it commits.
    // Every flush waiting on the same Idle gets the same verdict.
    const waiting = []
    const settle = () => {
        const errors = unreported_errors.splice( 0 )
        const failure = errors.length && new Error( `${ errors.length } save(s) failed: ${ errors.at( -1 )?.message ?? errors.at( -1 ) }`, { cause: errors.at( -1 ) } )
        waiting.splice( 0 ).forEach( ( { resolve, reject } ) => failure ? reject( failure ) : resolve() )
    }
    persister.addStatusListener( ( _, status ) => {
        if( status === IDLE && waiting.length ) settle()
    } )
    const wait_idle = () => new Promise( ( resolve, reject ) => {
        waiting.push( { resolve, reject } )
        if( persister.getStatus() === IDLE ) settle()
    } )

    // After a failed write, unchanged data never triggers autosave: a retry must force the repair save itself.
    // If that repair fails too, this caller fails directly (never via another caller's settled errors)
    const flush = async () => {
        if( needs_repair() ) {
            await persister.save().catch( () => {} )
            if( needs_repair() ) {

                // Report it once, to everyone waiting: a later healthy save must not inherit this error
                const failure = new Error( `Saving still fails`, { cause: unreported_errors.at( -1 ) } )
                unreported_errors.splice( 0 )
                waiting.splice( 0 ).forEach( ( { reject } ) => reject( failure ) )
                throw failure
            }
        }
        return wait_idle()
    }

    const destroy = async () => {
        await ready.catch( () => {} )
        await flush().catch( () => {} )
        synchronizer?.destroy()
        persister.destroy()
        drop_view( store )
        await close()
    }

    return { store, ready, persister, flush, on_save_error, destroy }
}
