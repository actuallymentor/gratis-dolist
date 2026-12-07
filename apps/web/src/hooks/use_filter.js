import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { StringParam, useQueryParam, withDefault } from 'use-query-params'
import { compile_search } from '@dolist/core'
import { use_labels, use_projects } from '@dolist/store/react'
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
 * A view's shorthand filter, kept in the URL (?q=) so filtered views survive reloads and links.
 * The view's default query is left out of the URL; clearing it to nothing writes `?q=`.
 * @param {string} [fallback] - the view's default query (Triage: `!has:due !has:deadline`)
 * @returns {{ q: string, set_q: Function, commit: Function, fallback: string, differs: boolean, search: object, settled: object, fn: Function, open: boolean, set_open: Function }}
 *   search = compile_search of what's typed (highlights, count); settled = the same, deferred so typing never waits on the list (fn = settled.fn);
 *   commit = write a pending edit to the URL now (field blur)
 */
export const use_filter = ( fallback = `` ) => {

    const [ param, set_param ] = useQueryParam( `q`, withDefault( StringParam, fallback ) )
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
        clearTimeout( timer.current )
        flush.current = null
        written.current = param
        set_local( param )
    }, [ pathname, param ] )

    // Unmount = already navigated: writing now would land in the next view's URL. The field commits on blur instead
    useEffect( () => () => clearTimeout( timer.current ), [] )
    const commit = () => {
        clearTimeout( timer.current )
        flush.current?.()
    }

    const set_q = value => {
        set_local( value )
        clearTimeout( timer.current )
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

    // Expanded state is global (F key works from anywhere) but each view starts calm
    const open = use_app_store( state => state.filter_open )
    const set_open = use_app_store( state => state.set_filter_open )
    useEffect( () => {
        set_open( false )
        return () => set_open( false )
    }, [ set_open ] )

    return { q, set_q, commit, fallback, differs: q.trim() !== fallback, search, settled, fn: settled.fn, open, set_open }
}
