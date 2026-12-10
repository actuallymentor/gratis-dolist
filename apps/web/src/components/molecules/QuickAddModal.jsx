import { plain_text } from '@dolist/core'
import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import styled from 'styled-components'
import toast from 'react-hot-toast'
import Modal from '../atoms/Modal'
import QuickAdd from './QuickAdd'
import { use_app_store } from '../../stores/app'

// The capture box, borderless inside the dialog
const Capture = styled( QuickAdd )`
    margin: 0; border: 0; border-radius: var(--radius); padding: .9rem 1rem;
    &:focus-within { box-shadow: none }
`

/**
 * Global capture (`n` from anywhere): quick add in a centered modal, own draft slot.
 * The one way to add (sidebar button, `n`, the home-screen "Add task" shortcut via `?add`). On a project (list or board) new tasks file into it; touch screens get the # @ ! row. Closes once the task is handed off.
 */
// Touch-first devices get the accessory row (no # / @ keys within thumb reach)
const coarse = typeof matchMedia === `function` && matchMedia( `(pointer: coarse)` ).matches

export default function QuickAddModal() {

    const open = use_app_store( state => state.quick_add_open )
    const set_open = use_app_store( state => state.set_quick_add_open )
    const mark_unsaved = use_app_store( state => state.mark_unsaved )
    const { pathname, search } = useLocation()
    const navigate = useNavigate()
    const close = () => set_open( false )

    // `?add` on any route (manifest shortcut) opens the modal, then leaves the URL clean so back/reload don't reopen it
    useEffect( () => {
        const params = new URLSearchParams( search )
        if( !params.has( `add` ) ) return
        params.delete( `add` )
        set_open( true )
        navigate( { pathname, search: params.size ? `?${ params }` : `` }, { replace: true } )
    }, [ pathname, search, navigate, set_open ] )

    // Leaving the page (Back, a link) dismisses it: the modal never floats over a page it wasn't opened on
    const opened_on = useRef( pathname )
    useEffect( () => {
        if( opened_on.current !== pathname ) set_open( false )
        opened_on.current = pathname
    }, [ pathname, set_open ] )

    // Open = about to type: an app update waits (badge) instead of reloading it away
    useEffect( () => {
        mark_unsaved( `quick-add-modal-open`, open )
        return () => mark_unsaved( `quick-add-modal-open`, false )
    }, [ open, mark_unsaved ] )

    useEffect( () => {
        if( !open ) return
        const on_key = event => event.key === `Escape` && set_open( false )
        window.addEventListener( `keydown`, on_key )
        return () => window.removeEventListener( `keydown`, on_key )
    }, [ open, set_open ] )

    if( !open ) return null

    const project_id = pathname.match( /^\/(?:projects|horizons)\/([^/]+)/ )?.[ 1 ]
    const defaults = project_id ? { project_id } : {}

    return <Modal label="New task" on_close={ close }>
        <Capture
            draft="quick-add-modal"
            defaults={ defaults }
            autofocus
            accessory={ coarse }
            on_submit={ close }
            on_added={ title => toast( `Added “${ plain_text( title ) }”`, { id: `added` } ) }
        />
    </Modal>
}
