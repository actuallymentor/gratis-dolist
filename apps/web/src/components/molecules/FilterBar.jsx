import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { Info, ListFilter, SlidersHorizontal, X } from 'lucide-react'
import { MAX_QUERY } from '@dolist/core'
import { use_labels, use_projects } from '@dolist/store/react'
import ShorthandField, { segments_of } from '../atoms/ShorthandField'
import FilterHelp from './FilterHelp'
import { project_tree } from '../../modules/selectors'
import { cycle_mode, mode_of, replace_term, set_mode, suggestions, term_at } from '../../modules/filter_query'

/* ---------------------------------------------------------------------------
   Header button: quiet, with a count of active terms
--------------------------------------------------------------------------- */

export const Toggle = styled.button`
    display: inline-flex; align-items: center; gap: .4rem; min-height: 36px; padding: 0 .8rem; margin-left: auto; align-self: center;
    border: 1px solid transparent; border-radius: 999px; background: none; color: var(--muted); font-size: .9rem; cursor: pointer;
    transition: background 160ms var(--ease), color 160ms var(--ease);

    & ~ & { margin-left: 0 } /* neighbours sit together at the right */
    &:hover, &[aria-expanded="true"], &[data-active] { background: var(--accent-tint); color: var(--accent-strong) }
    .count { min-width: 1.2rem; height: 1.2rem; padding: 0 .3rem; border-radius: 999px; display: grid; place-items: center; background: var(--accent-strong); color: var(--page); font-size: .72rem; font-weight: 700 }
`

export const FILTER_BUTTON_ID = `filter-toggle`

/**
 * The view's Filter button (goes in the Page header). F toggles it from anywhere.
 * @param {{ filter: ReturnType<import('../../hooks/use_filter').use_filter> }} props
 */
export const FilterButton = ( { filter } ) => {
    const { open, set_open, search, differs } = filter

    // The badge means "you narrowed this view": a view's own default (Triage) doesn't count
    const count = differs ? search.terms : 0
    return <Toggle id={ FILTER_BUTTON_ID } type="button" aria-expanded={ open } data-active={ count > 0 || undefined } onClick={ () => set_open( !open ) }>
        <ListFilter size={ 17 } strokeWidth={ 1.5 } aria-hidden />Filter
        { count > 0 && <span className="count" aria-label={ `${ count } active` }>{ count }</span> }
    </Toggle>
}

/* ---------------------------------------------------------------------------
   Bar: shorthand field + autocomplete, ⓘ help, optional GUI
--------------------------------------------------------------------------- */

const Wrap = styled.div`
    margin: -.75rem 0 1.25rem; display: grid; gap: .6rem;

    .summary { color: var(--muted); font-size: .9rem; display: flex; flex-wrap: wrap; align-items: baseline; gap: .35rem }
    .summary button { all: unset; cursor: pointer; border-radius: var(--radius-sm) }
    .summary button:focus-visible { box-shadow: 0 0 0 3px var(--accent-tint) }
    .summary .query { color: var(--fg); font-weight: 600; min-width: 0; max-width: 100%; overflow-wrap: anywhere }
    .summary mark { background: none; color: var(--accent-strong) }
    .summary mark[data-type="not"] { color: var(--bad) }
    .summary mark[data-unknown] { color: var(--muted); text-decoration: underline dotted }
    .summary mark[data-type="op"] { color: var(--fg); background: var(--sunk); border-radius: 3px; padding: 0 .1em }
    .summary mark[data-type="paren"] { color: var(--muted) }
    .summary mark[data-type="error"] { color: var(--bad); text-decoration: underline wavy var(--bad) }
    .error { color: var(--bad); font-size: .85rem; margin: -.25rem 0 0 .25rem }
    .summary .link { color: var(--accent-strong); text-decoration: underline }
`

const Bar = styled.div`
    position: relative; display: flex; align-items: center; gap: .4rem; min-height: 46px; padding: 0 .3rem 0 .8rem;
    border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface); color: var(--faint);
    &:focus-within { box-shadow: 0 0 0 5px var(--accent-tint); border-color: var(--accent) }

    .tally { font-size: .82rem; white-space: nowrap; font-variant-numeric: tabular-nums }
    .icon { all: unset; box-sizing: border-box; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; color: var(--muted); flex: none }
    .icon:hover, .icon[aria-pressed="true"] { background: var(--accent-tint); color: var(--accent-strong) }
    .icon:focus-visible { box-shadow: 0 0 0 3px var(--accent-tint), 0 0 0 1px var(--accent) }
`

const List = styled.ul`
    position: absolute; z-index: 30; top: calc( 100% + 6px ); left: 0; width: min( 24rem, 100% ); margin: 0; padding: .35rem; list-style: none;
    background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); box-shadow: 0 12px 32px #0002;

    li { display: flex; gap: .75rem; align-items: center; min-height: 40px; padding: 0 .65rem; border-radius: var(--radius-sm); cursor: pointer; color: var(--fg) }
    li[aria-selected="true"], li:hover { background: var(--accent-tint) }
    b { color: var(--accent-strong); min-width: 7.5rem; overflow-wrap: anywhere }
    b[data-negated] { color: var(--bad) }
    span { color: var(--muted); font-size: .85rem }
    p { margin: .3rem .65rem .2rem; color: var(--faint); font-size: .75rem }
`

const Keys = styled.div`
    display: none; gap: .4rem; overflow-x: auto;
    @media ( pointer: coarse ) { display: flex }

    button { min-width: 44px; height: 38px; padding: 0 .7rem; border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--surface); color: var(--accent-strong); font-weight: 700; cursor: pointer }
`

const Panel = styled.div`
    display: grid; gap: .35rem; padding: .8rem 1rem; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface);

    .row { display: grid; grid-template-columns: 6.5rem 1fr; align-items: center; gap: .75rem; min-height: 40px; font-size: .92rem }
    .seg { display: inline-flex; width: fit-content; border: 1px solid var(--line); border-radius: var(--radius-sm); overflow: hidden }
    .seg button { min-height: 34px; padding: 0 .85rem; border: 0; border-left: 1px solid var(--line); background: none; color: var(--fg); font-size: .85rem; cursor: pointer }
    .seg button:first-child { border-left: 0 }
    .seg button[aria-pressed="true"] { background: var(--sunk); font-weight: 700 }
    .seg button[aria-pressed="true"][data-mode="has"] { background: var(--accent-strong); color: var(--page) }
    .seg button[aria-pressed="true"][data-mode="lacks"] { background: var(--bad); color: var(--page) }
    .chips { display: flex; flex-wrap: wrap; gap: .35rem }
    .chips button { min-height: 32px; padding: 0 .8rem; border: 1px solid var(--line); border-radius: 999px; background: none; color: var(--fg); font-size: .85rem; cursor: pointer }
    .chips button[data-mode="has"] { background: var(--accent-strong); border-color: transparent; color: var(--page) }
    .chips button[data-mode="lacks"] { border-color: var(--bad); color: var(--bad); text-decoration: line-through }
    .hint { color: var(--muted); font-size: .8rem }

    @media ( max-width: 480px ) { .row { grid-template-columns: 1fr; gap: .25rem; padding-bottom: .35rem } }
    @container ( max-width: 24rem ) { .row { grid-template-columns: 1fr; gap: .25rem; padding-bottom: .35rem } } /* inside a narrow container (a Horizons lane) */
`

// GUI rows: each writes one has:/recurring term (Any = absent)
const ROWS = [
    [ `has:due`, `Date`, [ `Has`, `Lacks` ] ],
    [ `has:deadline`, `Deadline`, [ `Has`, `Lacks` ] ],
    [ `has:project`, `Project`, [ `Has`, `Lacks` ] ],
    [ `has:label`, `Labels`, [ `Has`, `Lacks` ] ],
    [ `recurring`, `Repeats`, [ `Yes`, `No` ] ],
    [ `has:parent`, `Subtask`, [ `Yes`, `No` ] ],
]

// Keys above the phone keyboard: # and @ are deep in iOS's layers
const KEYS = [ `!`, `#`, `@`, `has:` ]

// The controls add and remove plain terms: next to operators or groups that could change the meaning, so they step aside
const Gui = ( { q, set_q, combined } ) => combined ? <Panel aria-label="Filter controls">
    <p className="hint">This query uses and / or / ( ). Edit it as text; the controls only build plain term lists.</p>
</Panel> : <Panel aria-label="Filter controls">
    { ROWS.map( ( [ base, label, [ has, lacks ] ] ) => <div className="row" key={ base }>
        <span>{ label }</span>
        <div className="seg" role="group" aria-label={ label }>
            { [ [ `any`, `Any` ], [ `has`, has ], [ `lacks`, lacks ] ].map( ( [ mode, text ] ) => <button key={ mode } type="button" data-mode={ mode }
                aria-pressed={ mode_of( q, base ) === mode } onClick={ () => set_q( set_mode( q, base, mode ) ) }
            >{ text }</button> ) }
        </div>
    </div> ) }
    <div className="row">
        <span>Priority</span>
        <div className="chips" role="group" aria-label="Priority">
            { [ 1, 2, 3, 4 ].map( n => {
                const mode = mode_of( q, `p${ n }` )
                return <button key={ n } type="button" data-mode={ mode } aria-label={ `Priority ${ n }: ${ { any: `any`, has: `only`, lacks: `not` }[ mode ] }` }
                    onClick={ () => set_q( cycle_mode( q, `p${ n }` ) ) }
                >p{ n }</button>
            } ) }
            <span className="hint">Tap: only → not → any</span>
        </div>
    </div>
</Panel>

// Read-only highlighted query for the collapsed summary
const Highlighted = ( { value, spans } ) => segments_of( value, spans ).map( ( { text, span }, index ) => span
    ? <mark key={ index } data-type={ span.type } data-unknown={ span.unknown || undefined }>{ text }</mark>
    : <span key={ index }>{ text }</span> )

/**
 * A view's shorthand filter: collapsed to a summary line until opened (button, F), then a highlighted field with
 * autocomplete, an ⓘ syntax sheet and an optional GUI that only writes text. The query lives in the URL (use_filter).
 * @param {object} props
 * @param {ReturnType<import('../../hooks/use_filter').use_filter>} props.filter
 * @param {number} [props.shown] - tasks the filter lets through (with total: "12 of 40")
 * @param {number} [props.total]
 * @param {boolean} [props.always_open] - Search: the field is the page
 * @param {string} [props.label] - accessible name of the field
 * @param {boolean} [props.compact] - narrow homes (a Horizons lane): no leading icon or ⓘ, the field gets the room
 * @param {string} [props.button_id] - the button that opens this bar (focus returns there); default = the page's Filter button.
 *   A button inside a `[data-filter-scope]` element (a Horizons lane) sends Enter's focus to that scope's first card
 */
export default function FilterBar( { filter, shown, total, always_open = false, label = `Filter`, placeholder = `Filter… try #work, p1, !has:deadline`, button_id = FILTER_BUTTON_ID, compact = false, ...field_props } ) {

    const { q, set_q, commit, fallback, differs, search } = filter
    const open = always_open || filter.open

    // Clicks (GUI, Reset) write the URL at once; typing waits for a pause (use_filter)
    const apply = value => {
        set_q( value )
        commit()
    }

    const projects = use_projects()
    const labels = use_labels()
    const tree = useMemo( () => project_tree( projects ), [ projects ] )
    const label_names = useMemo( () => labels.map( ( { name } ) => name ), [ labels ] )

    const input = useRef( null )
    const list_id = useId()
    const [ caret, set_caret ] = useState( null ) // null = autocomplete hidden
    const [ active, set_active ] = useState( 0 )
    const [ arrowed, set_arrowed ] = useState( false ) // Enter / Tab only take a suggestion you meant (see on_key)
    const [ help, set_help ] = useState( false )
    const [ gui, set_gui ] = useState( false )

    const term = caret === null ? null : term_at( q, caret )
    const options = term ? suggestions( term.text, { projects: tree, labels: label_names } ) : []
    const current = Math.min( active, options.length - 1 )

    // The caret moves right after React writes the new value (layout effect): a next-frame move
    // would let a fast keystroke land first (`#Home ` + `!` → `#Home rec!`)
    const pending_caret = useRef( null )
    const place_caret = position => {
        pending_caret.current = position
        set_caret( position )
    }
    useLayoutEffect( () => {
        const position = pending_caret.current
        if( position === null || !input.current ) return
        pending_caret.current = null
        input.current.focus()
        input.current.setSelectionRange( position, position )
    } )

    // Opened on an existing query: start a fresh term, so typing never glues onto the last one.
    // Search opens on the last search selected instead: typing replaces it, an arrow key keeps it
    useLayoutEffect( () => {
        if( always_open ) {
            input.current?.select()
            return
        }
        if( !open || !q || /\s$/.test( q ) ) return
        set_q( `${ q } ` )
        place_caret( q.length + 1 )
    }, [ open ] ) // once per opening, not per keystroke

    const pick = option => {
        const next = replace_term( q, term, option.insert )
        set_q( next.text )
        place_caret( next.caret )
    }

    // Accessory keys insert at the caret, spaced off a previous word
    const insert = key => {
        const at = input.current?.selectionStart ?? q.length
        const spaced = at > 0 && !/(?:^|\s)!*$/.test( q.slice( 0, at ) ) ? ` ${ key }` : key // a pending ! joins: ! then has: = !has:
        set_q( q.slice( 0, at ) + spaced + q.slice( at ) )
        place_caret( at + spaced.length )
    }

    // Collapse to the summary; focus = the Filter button (Escape) or the first task, so j/k carry on (Enter)
    const close = to_list => {
        commit()
        filter.set_open( false )
        requestAnimationFrame( () => {
            const button = document.getElementById( button_id )
            const scope = button?.closest( `[data-filter-scope]` ) ?? document
            const target = to_list && scope.querySelector( `[data-task-id] .title` ) || button
            target?.focus()
        } )
    }

    const on_key = event => {
        if( event.nativeEvent.isComposing || event.keyCode === 229 ) return // Enter confirms an IME composition, not the filter (229: Safari)
        // Meant = looked at (arrows) or a sigil term; Tab also takes 2+ typed letters, so a lone `t` + Tab still leaves the field
        const partial = term?.text ?? ``
        const deliberate = arrowed || /^(?:!|#|@|has:)/i.test( partial )
        if( options.length && [ `ArrowDown`, `ArrowUp` ].includes( event.key ) ) {
            event.preventDefault()
            set_arrowed( true )
            set_active( ( current + ( event.key === `ArrowDown` ? 1 : -1 ) + options.length ) % options.length )
        } else if( options.length && ( event.key === `Tab` && !event.shiftKey && ( deliberate || partial.length > 1 ) || event.key === `Enter` && deliberate ) ) {
            event.preventDefault()
            pick( options[ current ] )
        } else if( event.key === `Enter` ) {
            event.preventDefault()
            if( always_open ) commit()
            else close( true )
        } else if( event.key === `Escape` ) {
            event.stopPropagation()
            if( options.length ) set_caret( null )
            else if( !always_open ) close( false )
        }
    }

    const reset = <button type="button" className="link" onClick={ () => apply( fallback ) }>{ fallback ? `Reset` : `Clear` }</button>

    if( !open && !q && !differs && !help ) return null

    return <Wrap>
        { !open && ( q || differs ) && <p className="summary">
            { q
                ? <>
                    { total !== undefined && <span>Showing { shown } of { total }:</span> }
                    <button type="button" className="query" onClick={ () => filter.set_open( true ) } aria-label={ `Edit filter ${ q }` }><Highlighted value={ q } spans={ search.spans } /></button>
                </>
                : <span>Showing all { total }, default filter off</span> }
            { differs && <>· { reset }</> }
        </p> }

        { open && <>
            <Bar>
                { !compact && <ListFilter size={ 17 } strokeWidth={ 1.5 } aria-hidden /> }
                <ShorthandField ref={ input } value={ q } spans={ search.spans } placeholder={ placeholder } aria-label={ label } spellCheck={ false } autoFocus
                    role="combobox" aria-autocomplete="list" aria-expanded={ options.length > 0 } aria-controls={ list_id }
                    aria-activedescendant={ options.length ? `${ list_id }-${ current }` : undefined }
                    onChange={ ( { target } ) => {
                        set_q( target.value )
                        set_caret( target.selectionStart )
                        set_active( 0 )
                        set_arrowed( false )
                    } }
                    onSelect={ ( { target } ) => document.activeElement === target && set_caret( target.selectionStart ) }
                    onBlur={ () => {
                        set_caret( null )
                        commit()
                    } }
                    maxLength={ MAX_QUERY }
                    onKeyDown={ on_key }
                    { ...field_props }
                />
                { total !== undefined && <span className="tally" aria-live="polite">{ shown } of { total }</span> }
                { differs && <button type="button" className="icon" aria-label={ fallback ? `Reset filter` : `Clear filter` } onClick={ () => {
                    apply( fallback )
                    place_caret( fallback.length )
                } }
                ><X size={ 16 } strokeWidth={ 1.75 } aria-hidden /></button> }
                { !compact && <button type="button" className="icon" aria-label="Filter syntax" onClick={ () => set_help( true ) }><Info size={ 18 } strokeWidth={ 1.5 } aria-hidden /></button> }
                <button type="button" className="icon" aria-label="Filter controls" aria-pressed={ gui } onClick={ () => set_gui( !gui ) }><SlidersHorizontal size={ 18 } strokeWidth={ 1.5 } aria-hidden /></button>

                { options.length > 0 && <List id={ list_id } role="listbox" aria-label="Suggestions">
                    { options.map( ( option, index ) => <li key={ option.insert } id={ `${ list_id }-${ index }` } role="option" aria-selected={ index === current }
                        onMouseDown={ event => event.preventDefault() } onClick={ () => pick( option ) } onMouseEnter={ () => set_active( index ) }
                    >
                        <b data-negated={ option.insert.startsWith( `!` ) || undefined }>{ option.insert }</b><span>{ option.hint }</span>
                    </li> ) }
                    <p>↑↓ choose · Tab inserts · ! in front negates</p>
                </List> }
            </Bar>
            <Keys aria-label="Insert">
                { KEYS.map( key => <button key={ key } type="button" onMouseDown={ event => event.preventDefault() } onClick={ () => insert( key ) }>{ key }</button> ) }
            </Keys>
            { search.errors[ 0 ] && <p className="error" role="status">{ search.errors[ 0 ].message }</p> }
            { gui && <Gui q={ q } set_q={ apply } combined={ search.spans.some( ( { type } ) => [ `op`, `paren`, `error` ].includes( type ) ) } /> }
        </> }

        { help && <FilterHelp on_close={ () => set_help( false ) } /> }
    </Wrap>
}
