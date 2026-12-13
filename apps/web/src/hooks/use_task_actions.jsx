import { plain_text } from '@dolist/core'
import { useCallback } from 'react'
import { StringParam, useQueryParams } from 'use-query-params'
import toast from 'react-hot-toast'
import { complete_task, uncomplete_task } from '@dolist/store'
import { use_store } from '@dolist/store/react'
import { use_today } from './use_today'
import { flush } from '../modules/dolist'

/**
 * Shared task interactions for every list:
 * complete with an Undo toast, and open the detail panel (kept in the URL as ?task=id, so it survives reloads and back works).
 * Opening a parent from one of its subtasks adds ?from=<subtask>, which the parent's panel highlights.
 */
export const use_task_actions = () => {

    const store = use_store()
    const today = use_today()
    const [ { task: open_id, from: from_id }, set_params ] = useQueryParams( { task: StringParam, from: StringParam } )

    const on_complete = useCallback( async task => {
        // Recurring tasks return the completed occurrence, so Undo reopens exactly that one
        const occurrence = complete_task( store, task.id, { today } ) ?? undefined
        // Ack only once on disk; a failed save is reported by the global save-error toast
        const saved = await flush().then( () => true, () => false )
        if( !saved ) return
        toast( t => <span>
            Completed “{ plain_text( task.title ) }”
            <button onClick={ () => {
                uncomplete_task( store, task.id, occurrence )
                toast.dismiss( t.id )
            } }
            >Undo</button>
        </span>, { id: `complete-${ task.id }` } )
    }, [ store, today ] )

    const on_open = useCallback( ( task, { from } = {} ) => set_params( { task: task.id, from }, `pushIn` ), [ set_params ] )
    const on_close = useCallback( () => set_params( { task: undefined, from: undefined }, `pushIn` ), [ set_params ] )

    // The ?from= highlight is one-shot: dropped once shown, so reload / Back don't replay it
    const clear_from = useCallback( () => set_params( { from: undefined }, `replaceIn` ), [ set_params ] )

    return { today, open_id, from_id, on_complete, on_open, on_close, clear_from }
}
