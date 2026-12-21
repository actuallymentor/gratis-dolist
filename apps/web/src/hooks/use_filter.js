import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { StringParam, useQueryParam, withDefault } from 'use-query-params'
import { compile_search } from '@dolist/core'
import { get_pref, set_pref } from '@dolist/store'
import { flush as flush_to_disk } from '../modules/dolist'
import { use_labels, use_pref, use_projects, use_store } from '@dolist/store/react'
import { use_today } from './use_today'
import { use_app_store } from '../stores/app'

// URL writes wait for a typing pause: each one is a router navigation (and Safari throttles replaceState)
const URL_DELAY = 300

// A parser throw must never blank the view (the query sits in a shareable URL): fall back to "no filter"
const safe_compile = ( query, ctx ) => {
    try {
        return compile_search( query, ctx )
    } catch ( error ) {
        console.error( `Filter query failed to compile`, error )
        return { spans: [ { type: `ignored`, start: 0, end: query.length, unknown: true } ], words: [], terms: 0, empty: true, fn: () => true }
    }
}

/**
 * A saved view's query: the synced `filter-<view>` pref (latest write on any device wins), else the view's default.
 * A link that carries ?q= is adopted into the pref once, then dropped from the URL, so the pref stays the one source.
 * Same shape as useQueryParam: [ value, set( value | undefined ) ], undefined = back to the default.
 */
const use_saved_query = ( view, fallback, link = true ) => {

    const store = use_store()
    const key = view ? `filter-${ view }` : null
    const saved = use_pref( key ?? `` )
    const [ linked, set_linked ] = useQueryParam( `q`, StringParam )

    // Every save is a real write (the default too, never a delete): a delete of a row this device hasn't seen yet
    // carries no timestamp, so an older filter from another device would win the merge. Unchanged = no write
    const write = next => {
        if( !key || next === get_pref( store, key ) ) return
        set_pref( store, key, next )
        flush_to_disk().catch( () => {} ) // failures surface through the global save-error toast
    }

    // A ?q= link becomes the saved filter, and leaves the URL in the same pass: the pref is the one source from here,
    // and nothing async can later strip a query off whatever page comes next
    useEffect( () => {
        if( !link || !key || linked === undefined || linked === null ) return
        write( linked.trim() === fallback ? fallback : linked )
        set_linked( undefined, `replaceIn` )
    }, [ link, key, linked ] ) // once per link (or once the linked project / label turns up from sync)

    const value = ( link ? linked : null ) ?? saved ?? fallback
    const set = next => write( next === undefined ? fallback : next )
    return [ value, set ]
}

/**
 * A view's shorthand filter. Saved views keep it in a synced pref (`filter-<save>`): it survives reloads and follows
 * the account across devices, the last filter set anywhere wins. Without `save` it lives in the URL (?q=) only.
 * @param {string} [fallback] - the view's default query (Triage: `!has:due !has:deadline`)
 * @param {{ save?: string, link?: boolean, local?: boolean }} [options]
 *   save = pref name (`triage`, `project-<id>`, `horizons-outside`…); a save key change commits the old key's draft, then shows the new one.
 *   link = adopt a ?q= link into the pref (default on; off for secondary filters like a Horizons lane).
 *   local = own open/closed state instead of the page-wide one the F key toggles
 * @returns {{ q: string, set_q: Function, commit: Function, fallback: string, differs: boolean, search: object, settled: object, fn: Function, open: boolean, set_open: Function }}
 *   search = compile_search of what's typed (highlights, count); settled = the same, deferred so typing never waits on the list (fn = settled.fn);
 *   commit = write a pending edit to the URL now (field blur)
 */
export const use_filter = ( fallback = ``, { save, link = true, local = false } = {} ) => {

    // Both hooks always run (hook order); the view picks its source
    const url = useQueryParam( `q`, withDefault( StringParam, fallback ) )
    const saved = use_saved_query( save, fallback, link )
    const [ param, set_param ] = save ? saved : url
    const projects = use_projects()
    const labels = use_labels()
    const today = use_today()

    // Typing reads local state; the URL follows after a pause. Outside URL changes (back/forward, links) are adopted
    const [ q, set_local ] = useState( param )
    const written = useRef( param )
    const timer = useRef( null )
    const flush = useRef( null )

    const { pathname } = useLocation()
    useEffect( () => {
        if( param === written.current ) return
        if( save && flush.current ) return // typing here beats a synced change landing mid-edit; this draft commits and wins
        clearTimeout( timer.current )
        flush.current = null
        written.current = param
        set_local( param )
    }, [ param ] )

    // Same page, another view (Back from project B to A): drop B's pending edit and draft, even when both URLs carry the same q
    const shown_path = useRef( pathname )
    useEffect( () => {
        if( pathname === shown_path.current ) return
        shown_path.current = pathname
        if( save ) return // one saved filter spans every board of the view: the draft carries over as is
        clearTimeout( timer.current )
        flush.current = null
        written.current = param
        set_local( param )
    }, [ pathname, param ] )

    // Unmount = already navigated: a URL write now would land in the next view's URL, so URL views drop it (the field commits on blur).
    // Saved views write a store pref, not the URL: their pending edit is still theirs, so it commits
    // A reload or tab close skips React cleanup: pagehide commits a saved view's pending edit too
    useEffect( () => {
        if( !save ) return () => clearTimeout( timer.current )
        const commit_now = () => {
            clearTimeout( timer.current )
            flush.current?.()
        }
        addEventListener( `pagehide`, commit_now )
        return () => {
            removeEventListener( `pagehide`, commit_now )
            commit_now()
        }
    }, [ save ] )
    const commit = () => {
        clearTimeout( timer.current )
        flush.current?.()
    }

    const set_q = value => {
        set_local( value )
        clearTimeout( timer.current )

        // Same query as stored (e.g. the space the bar adds on open): nothing to write, and no draft to defend against sync.
        // Unless a synced change landed mid-edit (skipped above): then this explicit value is a real edit and gets written
        if( value.trimEnd() === written.current.trimEnd() && param === written.current ) {
            flush.current = null
            return
        }
        flush.current = () => {
            flush.current = null
            const tidy = value.trimEnd() // the field may keep a trailing space for the next term; the URL doesn't
            const is_default = tidy.trim() === fallback
            written.current = is_default ? fallback : tidy // what the URL will decode to, so the echo isn't "outside"
            set_param( is_default ? undefined : tidy, `replaceIn` )
        }
        timer.current = setTimeout( () => flush.current?.(), URL_DELAY )
    }

    const ctx = useMemo( () => ( { today, projects, labels: labels.map( ( { name } ) => name ) } ), [ today, projects, labels ] )
    const search = useMemo( () => safe_compile( q, ctx ), [ q, ctx ] )
    // Lists filter on a deferred copy: one stable fn per settled query, so typing never waits on 10k rows
    const deferred = useDeferredValue( q )
    const settled = useMemo( () => safe_compile( deferred, ctx ), [ deferred, ctx ] )

    // Expanded state is global (F key works from anywhere) but each view starts calm; local filters keep their own
    const page_open = use_app_store( state => state.filter_open )
    const set_page_open = use_app_store( state => state.set_filter_open )
    const [ own_open, set_own_open ] = useState( false )
    const open = local ? own_open : page_open
    const set_open = local ? set_own_open : set_page_open
    useEffect( () => {
        if( local ) return
        set_page_open( false )
        return () => set_page_open( false )
    }, [ local, set_page_open ] )

    // Another saved filter in the same mounted page (project A → B): A's pending edit was committed to A by the cleanup above;
    // B shows its own query, closed, whatever the two values are
    const shown_save = useRef( save )
    useEffect( () => {
        if( save === shown_save.current ) return
        shown_save.current = save
        clearTimeout( timer.current )
        flush.current = null
        written.current = param
        set_local( param )
        set_open( false )
    }, [ save, param ] )

    return { q, set_q, commit, fallback, differs: q.trim() !== fallback, search, settled, fn: settled.fn, open, set_open }
}
