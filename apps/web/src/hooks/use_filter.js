import { useEffect, useMemo, useRef, useState } from 'react'
import { StringParam, useQueryParam, withDefault } from 'use-query-params'
import { compile_search } from '@dolist/core'
import { use_labels, use_projects } from '@dolist/store/react'
import { use_today } from './use_today'
import { use_app_store } from '../stores/app'

/**
 * A view's shorthand filter, kept in the URL (?q=) so filtered views survive reloads and links.
 * The view's default query is left out of the URL; clearing it to nothing writes `?q=`.
 * @param {string} [fallback] - the view's default query (Triage: `!has:due !has:deadline`)
 * @returns {{ q: string, set_q: Function, fallback: string, search: object, open: boolean, set_open: Function }}
 *   search = compile_search result ( fn, spans, terms, empty )
 */
export const use_filter = ( fallback = `` ) => {

    const [ param, set_param ] = useQueryParam( `q`, withDefault( StringParam, fallback ) )

    // Typing reads local state: router navigations run as transitions, so a field fed straight from the URL drops keystrokes.
    // The URL follows every edit; outside URL changes (back/forward, links) are adopted
    const [ q, set_local ] = useState( param )
    const written = useRef( param )
    useEffect( () => {
        if( param === written.current ) return
        written.current = param
        set_local( param )
    }, [ param ] )
    const projects = use_projects()
    const labels = use_labels()
    const today = use_today()

    const search = useMemo( () => compile_search( q, { today, projects, labels: labels.map( ( { name } ) => name ) } ), [ q, today, projects, labels ] )
    const set_q = value => {
        written.current = value
        set_local( value )
        set_param( value === fallback ? undefined : value, `replaceIn` )
    }

    // Expanded state is global (F key works from anywhere) but each view starts calm
    const open = use_app_store( state => state.filter_open )
    const set_open = use_app_store( state => state.set_filter_open )
    useEffect( () => {
        set_open( false )
        return () => set_open( false )
    }, [ set_open ] )

    return { q, set_q, fallback, search, open, set_open }
}
