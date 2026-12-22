import { get_pref, set_pref } from '@dolist/store'
import { use_pref, use_store } from '@dolist/store/react'
import { flush } from '../modules/dolist'
import { SORT_OPTIONS } from '../modules/sorts'

/**
 * A view's sort, in the synced pref `sort-<view>`: survives reloads and follows the account, like its filter.
 * @param {string} view - e.g. `horizons`
 * @returns {[ string | undefined, ( sort?: string ) => void ]} undefined = the view's own order (also for a sort this version doesn't know)
 */
export const use_sort = view => {

    const store = use_store()
    const key = `sort-${ view }`
    const saved = use_pref( key )
    const sort = SORT_OPTIONS.find( ( { id } ) => id === saved )?.id

    // Compared with what's stored, not shown: Default also clears a sort this version doesn't know, and picking again retries a failed save.
    // The default is written as an empty string, never deleted: a delete can lose the merge to an older device's choice
    const set_sort = ( next = `` ) => {
        if( next !== ( get_pref( store, key ) ?? `` ) ) set_pref( store, key, next )
        flush().catch( () => {} ) // failures surface through the global save-error toast
    }

    return [ sort, set_sort ]
}
