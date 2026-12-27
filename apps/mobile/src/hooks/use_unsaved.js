import { useEffect, useId } from 'react'
import { use_app_store } from '../stores/app'

// While `dirty`, this component holds unsent input: an app update waits for it
export const use_unsaved = dirty => {
    const id = useId()
    const mark_unsaved = use_app_store( state => state.mark_unsaved )
    useEffect( () => {
        mark_unsaved( id, !!dirty )
        return () => mark_unsaved( id, false )
    }, [ id, dirty, mark_unsaved ] )
}
