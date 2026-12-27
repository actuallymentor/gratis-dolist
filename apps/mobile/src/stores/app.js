import { create } from 'zustand'
import { normalize_layout } from '@dolist/app'
import { read, read_json, write, write_json } from '../modules/device'

// Labels and Completed start out of the bar, as on the web's phone layout; Settings links to both
export const default_tabs = () => ( { ...normalize_layout(), hidden: [ `labels`, `completed` ] } )

const TABS_KEY = `dolist:tabs`
const WELCOMED_KEY = `dolist:welcomed`

/**
 * UI-only state shared across screens. Task data never lives here.
 * - account: server session ( null = not checked yet ); sync_status: off | connecting | synced | offline | signed_out | other_account
 * - unsaved: ids of components holding unsent input, which block silent updates; update_ready: a newer version is downloaded
 * - tabs: { order, hidden } of the tab bar, per device; toasts: newest first; quick_add_open: the add sheet is showing
 * - welcomed: the first-launch screen was answered
 */
export const use_app_store = create( set => ( {
    account: null,
    sync_status: `off`,
    session_checked: false,
    unsaved: new Set(),
    update_ready: false,
    tabs: normalize_layout( read_json( TABS_KEY, default_tabs() ) ),
    toasts: [],
    quick_add_open: false,
    welcomed: !!read( WELCOMED_KEY ),

    set_account: account => set( { account } ),
    set_sync_status: sync_status => set( { sync_status } ),
    set_session_checked: session_checked => set( { session_checked } ),
    set_update_ready: update_ready => set( { update_ready } ),
    set_quick_add_open: quick_add_open => set( { quick_add_open } ),
    set_welcomed: () => {
        write( WELCOMED_KEY, `1` )
        set( { welcomed: true } )
    },
    set_tabs: tabs => {
        write_json( TABS_KEY, tabs )
        set( { tabs } )
    },
    mark_unsaved: ( id, dirty ) => set( ( { unsaved } ) => {
        if( unsaved.has( id ) === dirty ) return {}
        const next = new Set( unsaved )
        if( dirty ) next.add( id )
        else next.delete( id )
        return { unsaved: next }
    } ),
} ) )
