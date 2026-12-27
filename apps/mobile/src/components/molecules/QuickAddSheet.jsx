import { useEffect } from 'react'
import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router'
import { plain_text } from '@dolist/core'
import Sheet from '../atoms/Sheet'
import QuickAdd from './QuickAdd'
import { toast } from '../../modules/toast'
import { use_app_store } from '../../stores/app'

/**
 * The tab bar's Add: capture over whatever is showing. On a project's page or board, tasks go into that project.
 */
export default function QuickAddSheet() {

    const open = use_app_store( state => state.quick_add_open )
    const set_open = use_app_store( state => state.set_quick_add_open )
    const project_id = usePathname().match( /^\/(?:projects|horizons)\/([^/]+)/ )?.[ 1 ]

    // `?add` on any link opens it, then leaves the address clean so coming back doesn't reopen it
    const router = useRouter()
    const { add } = useGlobalSearchParams()
    useEffect( () => {
        if( add === undefined ) return
        set_open( true )
        router.setParams( { add: undefined } )
    }, [ add, router, set_open ] )

    if( !open ) return null

    const close = () => set_open( false )
    return <Sheet label="New task" on_close={ close }>
        <QuickAdd autofocus draft="quick-add-modal" defaults={ project_id ? { project_id } : {} } on_submit={ close }
            on_added={ title => toast( `Added “${ plain_text( title ) }”`, { id: `added` } ) }
        />
    </Sheet>
}
