import { useCallback } from 'react'
import { useRouter } from 'expo-router'
import { plain_text } from '@dolist/core'
import { complete_task, uncomplete_task } from '@dolist/store'
import { use_store } from '@dolist/store/react'
import { flush } from '../modules/dolist'
import { toast } from '../modules/toast'
import { use_today } from './use_today'

/**
 * Shared task interactions for every list: complete with an Undo toast, and open the task's screen.
 * Opening a parent from one of its subtasks passes that subtask, which the parent's screen highlights.
 */
export const use_task_actions = () => {

    const store = use_store()
    const today = use_today()
    const router = useRouter()

    const on_complete = useCallback( async task => {
        // Recurring tasks return the completed occurrence, so Undo reopens exactly that one
        const occurrence = complete_task( store, task.id, { today } ) ?? undefined
        // Say so only once on disk; a failed save has its own message
        const saved = await flush().then( () => true, () => false )
        if( saved ) toast( `Completed “${ plain_text( task.title ) }”`, { id: `complete-${ task.id }`, undo: () => uncomplete_task( store, task.id, occurrence ) } )
    }, [ store, today ] )

    const on_open = useCallback( ( task, { from } = {} ) => router.push( { pathname: `/task/[id]`, params: { id: task.id, ...from && { from } } } ), [ router ] )

    return { today, on_complete, on_open }
}
