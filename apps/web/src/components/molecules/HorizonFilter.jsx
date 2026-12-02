import { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import { Check, SlidersHorizontal, X } from 'lucide-react'
import { ArrayParam, NumericArrayParam, StringParam, useQueryParams, withDefault } from 'use-query-params'
import { project_subtree } from '@dolist/store'
import { use_labels, use_projects } from '@dolist/store/react'
import Modal from '../atoms/Modal'
import { project_tree } from '../../modules/selectors'

// Facets live in the URL (?project=…&label=…&p=1&from=…&to=…): reloads and links keep the view
const PARAMS = {
    project: withDefault( ArrayParam, [] ),
    label: withDefault( ArrayParam, [] ),
    p: withDefault( NumericArrayParam, [] ),
    from: StringParam,
    to: StringParam,
}

const PRIORITIES = [ 1, 2, 3, 4 ]

// p4 is also "no priority set"
const priority_name = value => value === 4 ? `p4 · none` : `p${ value }`

// Floating ISO date `days` from an ISO date
const shift = ( iso, days ) => {
    const date = new Date( `${ iso }T12:00` )
    date.setDate( date.getDate() + days )
    return date.toLocaleDateString( `sv` )
}

const start_of_month = iso => `${ iso.slice( 0, 8 ) }01`

const end_of_month = iso => {
    const date = new Date( `${ iso }T12:00` )
    return new Date( date.getFullYear(), date.getMonth() + 1, 0, 12 ).toLocaleDateString( `sv` )
}

// A real calendar date in floating ISO form, else undefined (hand-edited URLs: `garbage`, `2026-13-45`)
const valid_date = value => /^\d{4}-\d\d-\d\d$/.test( value ?? `` ) && new Date( `${ value }T12:00` ).toLocaleDateString( `sv` ) === value ? value : undefined

const short_date = iso => new Date( `${ iso }T12:00` ).toLocaleDateString( undefined, { day: `numeric`, month: `short` } )

const range_label = ( from, to ) => from && to ? from === to ? short_date( from ) : `${ short_date( from ) } – ${ short_date( to ) }`
    : from ? `From ${ short_date( from ) }` : `Until ${ short_date( to ) }`

/**
 * The active Horizons filter, read from the URL
 * @returns {{ filter: object, active: number, chips: object[], picked: object, tree: object[], set: Function, toggle: Function, clear: Function }}
 */
export const use_horizon_filter = () => {

    const projects = use_projects()
    const label_rows = use_labels()
    const [ params, set_params ] = useQueryParams( PARAMS )

    return useMemo( () => {

        const tree = project_tree( projects )
        const by_id = new Map( tree.map( project => [ project.id, project ] ) )
        const label_of = new Map( label_rows.map( ( { name } ) => [ name.toLowerCase(), name ] ) )

        // URL values are untrusted: unknown (deleted, renamed, junk) values are dropped rather than emptying the board,
        // and every write goes back from these clean lists, so junk never sticks
        const known = [ ...new Set( params.project.filter( id => by_id.has( id ) ) ) ]
        const labels = [ ...new Set( params.label.map( name => label_of.get( `${ name ?? `` }`.toLowerCase() ) ).filter( Boolean ) ) ]
        const priorities = [ ...new Set( params.p.filter( value => PRIORITIES.includes( value ) ) ) ]
        const [ start, end ] = [ valid_date( params.from ), valid_date( params.to ) ]
        const [ from, to ] = start && end && start > end ? [ end, start ] : [ start, end ] // reversed range = swapped

        // A picked project brings its subprojects: those show as implied (checked, locked), and a pick already
        // covered by a picked ancestor is folded into it, so chips and checkboxes never disagree
        const implied = new Set( known.flatMap( id => [ ...project_subtree( projects, id ) ].filter( sub => sub !== id ) ) )
        const picked = known.filter( id => !implied.has( id ) )
        const project_ids = picked.length ? new Set( [ ...picked, ...implied ] ) : null

        const clean = { project: picked, label: labels, p: priorities }


        const set = patch => set_params( patch, `replaceIn` )
        const without = ( key, value ) => set( { [ key ]: clean[ key ].filter( item => item !== value ) } )
        const toggle = ( key, value ) => clean[ key ].includes( value ) ? without( key, value ) : set( { [ key ]: [ ...clean[ key ], value ] } )

        // One removable chip per value: the main surface shows what's applied, the modal holds the controls
        const chips = [
            ...picked.map( id => ( { key: `project:${ id }`, text: `#${ by_id.get( id ).path }`, remove: () => without( `project`, id ) } ) ),
            ...labels.map( name => ( { key: `label:${ name }`, text: `@${ name }`, remove: () => without( `label`, name ) } ) ),
            ...priorities.map( value => ( { key: `p:${ value }`, text: priority_name( value ), remove: () => without( `p`, value ) } ) ),
            ...from || to ? [ { key: `dates`, text: range_label( from, to ), remove: () => set( { from: undefined, to: undefined } ) } ] : [],
        ]

        return {
            filter: { project_ids, labels, priorities, from, to },
            active: chips.length,
            chips,
            picked: { ...clean, from, to, implied },
            tree,
            set,
            toggle,
            clear: () => set( { project: undefined, label: undefined, p: undefined, from: undefined, to: undefined } ),
        }
    }, [ projects, label_rows, params, set_params ] )
}

const Bar = styled.div`
    display: flex; flex-wrap: wrap; align-items: center; gap: .4rem; margin: -.75rem 0 1.25rem;
    p + & { margin-top: -.5rem }

    button {
        display: inline-flex; align-items: center; gap: .35rem; min-height: 36px; padding: 0 .85rem; cursor: pointer;
        border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--muted); font: inherit; font-size: .88rem;
        transition: background 160ms var(--ease), border-color 160ms var(--ease), color 160ms var(--ease);
    }
    button:hover { border-color: var(--accent); color: var(--fg) }
    button:focus-visible { outline: none; box-shadow: 0 0 0 5px var(--accent-tint) }
    button[data-active] { background: var(--accent-tint); border-color: var(--accent); color: var(--fg) }
    button.chip { padding: 0 .55rem 0 .75rem; background: var(--sunk); border-color: transparent; color: var(--fg) }
    button.clear { border-color: transparent; background: none }
`

const Sheet = styled.div`
    display: grid; gap: 1.25rem; padding: 1.25rem;

    header { display: flex; justify-content: space-between; align-items: center; margin: 0 }
    h2 { font: 600 1.15rem var(--font-head) }
    h3 { font: 600 .8rem var(--font-body); color: var(--muted); text-transform: uppercase; letter-spacing: .04em; margin-bottom: .5rem }
    .empty { color: var(--faint); font-size: .88rem }

    .pills { display: flex; flex-wrap: wrap; gap: .4rem }
    .pills button {
        display: inline-flex; align-items: center; gap: .35rem; min-height: 36px; padding: 0 .85rem; cursor: pointer;
        border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--muted); font: inherit; font-size: .88rem;
    }
    .pills button:hover { border-color: var(--accent) }
    .pills button[aria-pressed="true"] { background: var(--accent-tint); border-color: var(--accent); color: var(--fg) }
    .pills button:focus-visible { outline: none; box-shadow: 0 0 0 5px var(--accent-tint) }

    ul { list-style: none; padding: 0; margin: 0; max-height: 16rem; overflow-y: auto; border: 1px solid var(--line-soft); border-radius: var(--radius-sm) }
    li label { display: flex; align-items: center; gap: .6rem; min-height: 40px; padding: 0 .75rem; cursor: pointer }
    li label:hover { background: var(--sunk) }
    li label[data-implied] { color: var(--muted); cursor: default }
    li input { accent-color: var(--accent); width: 1rem; height: 1rem }

    .dates { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; margin-bottom: .5rem }
    .dates label { display: grid; gap: .25rem; color: var(--muted); font-size: .85rem }
    .dates input { min-height: 40px; padding: 0 .6rem; font: inherit; color: var(--fg); background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-sm) }
    .dates input:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 5px var(--accent-tint) }

    footer { display: flex; justify-content: space-between; gap: .5rem }
    footer button { min-height: 44px; padding: 0 1.1rem; border-radius: 999px; font: inherit; cursor: pointer; border: 1px solid var(--line); background: none; color: var(--muted) }
    footer button.done { border: 0; background: var(--accent-strong); color: var(--page); font-weight: 600 }
    .close { all: unset; cursor: pointer; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 999px; color: var(--muted) }
    .close:hover, .close:focus-visible { background: var(--sunk) }
`

/**
 * Date input with a local draft: typing passes through partial values (`0002-12-03` while the year is typed),
 * so only complete, plausible dates reach the URL. Clearing commits at once.
 */
const DateField = ( { label, value, on_commit, ...props } ) => {

    const [ draft, set_draft ] = useState( value ?? `` )
    useEffect( () => set_draft( value ?? `` ), [ value ] )

    const on_change = ( { target } ) => {
        set_draft( target.value )
        if( !target.value ) on_commit( undefined )
        else if( valid_date( target.value ) && target.value >= `1900` ) on_commit( target.value )
    }

    return <label>{ label }<input type="date" value={ draft } onChange={ on_change } { ...props } /></label>
}

const Pill = ( { on, children, ...props } ) => <button type="button" aria-pressed={ on } { ...props }>
    { on && <Check size={ 14 } strokeWidth={ 2 } aria-hidden /> }{ children }
</button>

/**
 * Horizons filter: one quiet "Filter" button + removable chips for what's applied; the modal holds the controls.
 * Changes apply live, so the board behind updates while picking.
 */
export default function HorizonFilter( { state, today, scoped, count } ) {

    const labels = use_labels()
    const [ open, set_open ] = useState( false )
    const { picked, tree, chips, active, set, toggle, clear } = state

    const presets = [
        [ `Today`, today, today ],
        [ `Next 7 days`, today, shift( today, 6 ) ],
        [ `This month`, start_of_month( today ), end_of_month( today ) ],
        [ `Overdue`, undefined, shift( today, -1 ) ],
    ]

    return <>
        <Bar role="group" aria-label="Horizons filter">
            <button type="button" onClick={ () => set_open( true ) } data-active={ active ? true : undefined } aria-haspopup="dialog">
                <SlidersHorizontal size={ 15 } strokeWidth={ 1.75 } aria-hidden /> Filter{ active ? ` · ${ active }` : `` }
            </button>
            { chips.map( chip => <button key={ chip.key } type="button" className="chip" onClick={ chip.remove } aria-label={ `Remove filter ${ chip.text }` }>
                { chip.text } <X size={ 14 } strokeWidth={ 2 } aria-hidden />
            </button> ) }
            { active > 1 && <button type="button" className="clear" onClick={ clear }>Clear all</button> }
        </Bar>

        { open && <Modal label="Filter Horizons" on_close={ () => set_open( false ) } width="30rem"
            onKeyDown={ event => event.key === `Escape` && set_open( false ) }
        >
            <Sheet>
                <header>
                    <h2>Filter</h2>
                    <button className="close" onClick={ () => set_open( false ) } aria-label="Close filter" autoFocus><X size={ 18 } aria-hidden /></button>
                </header>

                { !scoped && <section aria-label="Projects">
                    <h3>Projects</h3>
                    { tree.length ? <ul>
                        { tree.map( project => {
                            const implied = picked.implied.has( project.id )
                            return <li key={ project.id }>
                                <label style={ { paddingLeft: `${ .75 + project.depth * 1.1 }rem` } } data-implied={ implied || undefined }>
                                    <input type="checkbox" checked={ implied || picked.project.includes( project.id ) } disabled={ implied } onChange={ () => toggle( `project`, project.id ) } />
                                    { project.name }
                                </label>
                            </li>
                        } ) }
                    </ul> : <p className="empty">No projects yet.</p> }
                </section> }

                <section aria-label="Labels">
                    <h3>Labels</h3>
                    { labels.length ? <div className="pills">
                        { labels.map( ( { id, name } ) => <Pill key={ id } on={ picked.label.includes( name ) } onClick={ () => toggle( `label`, name ) }>@{ name }</Pill> ) }
                    </div> : <p className="empty">No labels yet.</p> }
                </section>

                <section aria-label="Priority">
                    <h3>Priority</h3>
                    <div className="pills">
                        { PRIORITIES.map( value => <Pill key={ value } on={ picked.p.includes( value ) } onClick={ () => toggle( `p`, value ) }>{ priority_name( value ) }</Pill> ) }
                    </div>
                </section>

                <section aria-label="Dates">
                    <h3>Date or deadline</h3>
                    <div className="dates">
                        <DateField label="From" value={ picked.from } max={ picked.to } on_commit={ from => set( { from, to: picked.to } ) } />
                        <DateField label="To" value={ picked.to } min={ picked.from } on_commit={ to => set( { from: picked.from, to } ) } />
                    </div>
                    <div className="pills">
                        { presets.map( ( [ name, from, to ] ) => {
                            const on = picked.from === from && picked.to === to
                            return <Pill key={ name } on={ on } onClick={ () => set( on ? { from: undefined, to: undefined } : { from, to } ) }>{ name }</Pill>
                        } ) }
                    </div>
                </section>

                <footer>
                    <button type="button" onClick={ clear }>Clear all</button>
                    <button type="button" className="done" onClick={ () => set_open( false ) }>Show { count } { count === 1 ? `task` : `tasks` }</button>
                </footer>
            </Sheet>
        </Modal> }
    </>
}
