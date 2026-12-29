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
 * - tabs: { order, hidden } of the tab bar, per device; toasts: newest first; quick_add_open: the add sheet is showing
 * - search_visits: taps on the Search tab, each starts a new search
 * - welcomed: the first-launch screen was answered
 * - new_app: a newer app to install over this one (modules/new_app.js), null = none known
 */
export const use_app_store = create( set => ( {
    account: null,
    sync_status: `off`,
    session_checked: false,
    tabs: normalize_layout( read_json( TABS_KEY, default_tabs() ) ),
    toasts: [],
    quick_add_open: false,
    search_visits: 0,
    welcomed: !!read( WELCOMED_KEY ),
    new_app: null,

    set_account: account => set( { account } ),
    set_sync_status: sync_status => set( { sync_status } ),
    set_session_checked: session_checked => set( { session_checked } ),
    set_new_app: new_app => set( { new_app } ),
    set_quick_add_open: quick_add_open => set( { quick_add_open } ),
    visit_search: () => set( ( { search_visits } ) => ( { search_visits: search_visits + 1 } ) ),
    set_welcomed: () => {
        write( WELCOMED_KEY, `1` )
        set( { welcomed: true } )
    },
    set_tabs: tabs => {
        write_json( TABS_KEY, tabs )
        set( { tabs } )
    },
} ) )
