import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { useIsFocused } from 'expo-router'
import { compile_filter } from '@dolist/app'
import { get_pref, set_pref } from '@dolist/store'
import { use_labels, use_pref, use_projects, use_store } from '@dolist/store/react'
import { flush } from '../modules/dolist'
import { use_today } from './use_today'

// A write per typing pause, not per key
const WRITE_DELAY = 300

/**
 * A view's shorthand filter, kept in the synced pref `filter-<save>` (the same one the web app uses): it survives
 * restarts and follows the account, the last filter set anywhere wins.
 * @param {string} save - pref name (`triage`, `project-<id>`, `horizons-outside`…); fixed for the screen's lifetime
 * @param {{ fallback?: string, link?: string, always_open?: boolean }} [options] - always_open = the bar never closes (Search); fallback = the view's default query; link = a ?q= the screen was opened with, adopted once
 * @returns {{ q: string, set_q: Function, commit: Function, fallback: string, differs: boolean, search: object, settled: object, fn: Function, open: boolean, set_open: Function }}
 *   search = compiled as typed (highlights); settled / fn = the same, deferred so typing never waits on the list; commit = write a pending edit now
 */
export const use_filter = ( save, { fallback = ``, link, always_open = false } = {} ) => {

    const store = use_store()
    const key = `filter-${ save }`
    const stored = use_pref( key ) ?? fallback
    const projects = use_projects()
    const labels = use_labels()
    const today = use_today()

    const [ draft, set_draft ] = useState( null ) // null = nothing pending, the stored query shows
    const [ open, set_open ] = useState( false )
    const timer = useRef( null )
    const pending = useRef( null )
    const q = draft ?? stored

    // Every save is a real write (the default too, never a delete): a delete of a row this device hasn't seen yet
    // carries no timestamp, so an older filter from another device would win the merge
    const commit = () => {
        clearTimeout( timer.current )
        if( pending.current === null ) return
        const tidy = pending.current.trimEnd()
        const next = tidy.trim() === fallback ? fallback : tidy
        pending.current = null
        if( next !== ( get_pref( store, key ) ?? fallback ) ) set_pref( store, key, next )
        flush().catch( () => {} ) // failures surface through the save-error toast
    }
    const set_q = value => {
        pending.current = value
        set_draft( value )
        clearTimeout( timer.current )
        timer.current = setTimeout( commit, WRITE_DELAY )
    }

    // Typing here beats a synced change landing mid-edit. Closed, the bar follows the stored query again
    const latest = useRef( commit )
    latest.current = commit
    useEffect( () => {
        if( !open && !always_open ) set_draft( null )
    }, [ open, always_open, stored ] )

    useEffect( () => {
        if( typeof link === `string` ) set_q( link ) // an empty one clears the filter
    }, [ link ] )

    // Leaving the screen or the app writes what was typed
    const focused = useIsFocused()
    useEffect( () => {
        if( focused ) return
        latest.current()
        set_open( false )
        set_draft( null )
    }, [ focused ] )
    useEffect( () => {
        const app = AppState.addEventListener( `change`, state => state === `background` && latest.current() )
        return () => {
            app.remove()
            latest.current()
        }
    }, [] )

    const ctx = useMemo( () => ( { today, projects, labels: labels.map( ( { name } ) => name ) } ), [ today, projects, labels ] )
    const search = useMemo( () => compile_filter( q, ctx ), [ q, ctx ] )
    const deferred = useDeferredValue( q )
    const settled = useMemo( () => compile_filter( deferred, ctx ), [ deferred, ctx ] )

    return { q, set_q, commit, fallback, differs: q.trim() !== fallback, search, settled, fn: settled.fn, open, set_open }
}
