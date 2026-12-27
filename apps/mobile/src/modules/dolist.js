import { openDatabaseAsync } from 'expo-sqlite'
import { current_db } from '@dolist/app'
import { create_dolist_store } from '@dolist/store'
import { sqlite_persister } from '@dolist/store/sqlite'
import { read, write } from './device'

// Server time minus device time (ms), from /api/session: stamps stay honest on a phone with a wrong clock
const OFFSET_KEY = `dolist:clock-offset`
let clock_offset = Number( read( OFFSET_KEY ) ) || 0
export const set_clock_offset = offset => {
    clock_offset = offset
    write( OFFSET_KEY, String( Math.round( offset ) ) )
}

/**
 * The app's one local store. `flush()` resolves once queued writes are committed to SQLite:
 * every "Added", "Completed" or cleared draft waits for it, so a toast means "on disk".
 */
export const dolist = create_dolist_store( {
    name: current_db( { get: read } ),
    tabs: false,
    create_persister: sqlite_persister( name => openDatabaseAsync( name ) ),
    get_now: () => Date.now() + clock_offset,
} )
export const flush = () => dolist.flush()
