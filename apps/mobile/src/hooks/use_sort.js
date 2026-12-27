import { get_pref, set_pref } from '@dolist/store'
import { use_pref, use_store } from '@dolist/store/react'
import { sort_by_id } from '@dolist/app'
import { flush } from '../modules/dolist'

/**
 * A view's sort, in the synced pref `sort-<view>` (the same one the web app uses).
 * @param {string} view - e.g. `horizons`
 * @returns {[ string | undefined, ( sort?: string ) => void ]} undefined = the view's own order
 */
export const use_sort = view => {

    const store = use_store()
    const key = `sort-${ view }`
    const sort = sort_by_id( use_pref( key ) )?.id

    // The default is written as an empty string, never deleted: a delete can lose the merge to an older device's choice
    const set_sort = ( next = `` ) => {
        if( next !== ( get_pref( store, key ) ?? `` ) ) set_pref( store, key, next )
        flush().catch( () => {} ) // failures surface through the save-error toast
    }

    return [ sort, set_sort ]
}
