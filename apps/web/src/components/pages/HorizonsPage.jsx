import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import styled from 'styled-components'
import toast from 'react-hot-toast'
import { ListFilter } from 'lucide-react'
import { default_horizons_recipe, distribute, family_of, move_family, plain_text, sorter } from '@dolist/core'
import { update_task } from '@dolist/store'
import { use_store, use_tasks } from '@dolist/store/react'
import Page from '../atoms/Page'
import FamilyCard, { FamilyIndex } from '../molecules/FamilyCard'
import FilterBar, { FilterButton } from '../molecules/FilterBar'
import SortButton from '../molecules/SortButton'
import { use_filter } from '../../hooks/use_filter'
import { use_sort } from '../../hooks/use_sort'
import { use_task_actions } from '../../hooks/use_task_actions'
import { filter_families, open_families } from '../../modules/selectors'
import { use_family_index } from '../../hooks/use_family_index'
import { use_project_scope } from '../../hooks/use_project_scope'
import { use_app_store } from '../../stores/app'
import { combo_of } from '../../modules/keymap'

// Cards rendered per lane before "Show more": keeps 10k-task boards light (plan §5)
const PAGE = 50

// Everything no rolling lane takes (undated, or further out than a quarter); dropping here clears the date
const SOMEDAY = { id: `outside`, name: `Someday` }

// Lanes share the full width; below ~5 × 15rem the board scrolls sideways (snapping per lane), phones stack
const Board = styled.div`
    display: grid; grid-template-columns: repeat( 5, minmax( 15rem, 1fr ) ); gap: 1rem; align-items: start;
    overflow-x: auto; scroll-snap-type: x proximity; padding-bottom: .5rem;
    > section { scroll-snap-align: start }

    @media ( max-width: 560px ) { grid-template-columns: 1fr; overflow-x: visible }
`

const Lane = styled.section`
    display: grid; gap: .45rem; align-content: start; min-height: 10rem; padding: .6rem;
    border-radius: var(--radius); background: var(--sunk); outline: 2px dashed transparent;
    transition: background 160ms var(--ease), outline-color 160ms var(--ease);

    &[data-drop="ok"] { background: var(--accent-tint); outline-color: var(--accent) }
    &[data-drop="refused"] { outline-color: var(--bad) }

    container-type: inline-size;

    header { display: flex; align-items: center; gap: .25rem; min-height: 32px; padding: 0 0 .15rem .25rem }
    h2 { font: 600 .95rem var(--font-head) }
    .count { margin-left: auto; padding-right: .25rem; color: var(--faint); font-weight: 500; font-variant-numeric: tabular-nums }

    /* Quiet until hovered, focused or in use: the lane's own filter */
    .lane-filter { position: relative; width: 28px; height: 28px; border: 0; border-radius: 50%; display: grid; place-items: center; background: none; color: var(--faint); cursor: pointer; opacity: 0; transition: opacity 160ms var(--ease), background 160ms var(--ease), color 160ms var(--ease) }
    .lane-filter::after { content: ""; position: absolute; inset: -8px }
    &:hover .lane-filter, .lane-filter:focus-visible, .lane-filter[aria-expanded="true"], .lane-filter[data-active] { opacity: 1 }
    .lane-filter:hover, .lane-filter[aria-expanded="true"], .lane-filter[data-active] { background: var(--accent-tint); color: var(--accent-strong) }
    .lane-filter:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--accent-tint), 0 0 0 1px var(--accent) }
    @media ( hover: none ) { .lane-filter { opacity: 1 } }

    /* The shared filter bar, fitted to a lane */
    .filter:empty { display: none }
    .filter > div { margin: 0 0 .25rem }
    .filter .tally { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset( 50% ); white-space: nowrap } /* the header shows it; screen readers still hear it */
    .empty { color: var(--faint); font-size: .85rem; padding: .25rem }
    .refusal { color: var(--bad); font-size: .8rem; padding: 0 .25rem }
    .more { all: unset; cursor: pointer; min-height: 44px; text-align: center; color: var(--muted); font-size: .88rem; border-radius: var(--radius-sm) }
    .more:hover, .more:focus-visible { background: var(--surface); color: var(--fg) }
`

const Mover = styled.div`
    position: fixed; inset: 0; z-index: 40; display: grid; place-items: center; padding: 1rem; background: #1a1a2e33;

    [role="menu"] { background: var(--surface); border-radius: var(--radius); padding: .5rem; min-width: min( 18rem, 100% ); box-shadow: 0 12px 32px #0003 }
    p { color: var(--muted); font-size: .85rem; padding: .35rem .6rem; overflow-wrap: anywhere }
    button { all: unset; display: flex; justify-content: space-between; gap: 1rem; width: 100%; box-sizing: border-box; min-height: 44px; padding: 0 .75rem; border-radius: var(--radius-sm); cursor: pointer }
    button:hover, button:focus-visible { background: var(--accent-tint) }
    button[aria-disabled="true"] { color: var(--faint); cursor: not-allowed }
    small { color: var(--bad); text-align: right }
`

const Scope = styled.p`
    margin: -.75rem 0 1.25rem; color: var(--muted); font-size: .9rem;
    a { color: inherit }
    .link { all: unset; cursor: pointer; text-decoration: underline }
`

/**
 * One Horizons lane, with its own saved filter (`filter-horizons-<lane id>`, synced): it narrows this lane after the board filter,
 * e.g. `!#reference` on Someday. Same rules as every filter: members match first, so a matching subtask of a hidden parent
 * still shows (with its breadcrumb). The lane only hides; which lane a family sits in stays the board's call.
 * @param {object} props
 * @param {{ id: string, name: string, tasks: object[] }} props.lane - entries the board filter placed here
 * @param {( entries: object[], fn: Function ) => { entries: object[], cards: number }} props.narrow - those cards' members through fn, in lane order
 * @param {{ current: object }} props.lane_fns - lane id → active filter fn (the board's drop toast reads it)
 * @param {( entries: object[], narrowed: boolean ) => React.ReactNode} props.children - renders the lane's cards
 */
const HorizonLane = ( { lane, narrow, lane_fns, children, ...props } ) => {

    const filter = use_filter( ``, { save: `horizons-${ lane.id }`, link: false, local: true } )
    const active = !filter.settled.empty
    const narrowed = useMemo( () => active ? narrow( lane.tasks, filter.fn ) : { entries: lane.tasks, cards: lane.tasks.length }, [ active, narrow, lane.tasks, filter.fn ] )
    const { entries } = narrowed
    const button_id = `lane-filter-${ lane.id }`

    useEffect( () => {
        lane_fns.current[ lane.id ] = active ? filter.fn : null
    }, [ lane_fns, lane.id, active, filter.fn ] )

    const terms = filter.search.empty ? 0 : filter.search.terms
    return <Lane aria-label={ lane.name } data-filter-scope { ...props }>
        <header>
            <h2>{ lane.name }</h2>
            <button id={ button_id } type="button" className="lane-filter" aria-expanded={ filter.open } data-active={ terms > 0 || undefined }
                aria-label={ terms ? `Filter ${ lane.name }, ${ terms } active` : `Filter ${ lane.name }` }
                title={ terms ? filter.q : `Filter this lane` } onClick={ () => filter.set_open( !filter.open ) }
            ><ListFilter size={ 15 } strokeWidth={ 1.5 } aria-hidden /></button>
            <span className="count" aria-label={ `${ entries.length } tasks` }>{ entries.length }</span>
        </header>
        <div className="filter"><FilterBar filter={ filter } shown={ narrowed.cards } total={ lane.tasks.length } button_id={ button_id } compact
            label={ `Filter ${ lane.name }` } placeholder="Filter lane… try !#ref"
        /></div>
        { children( entries, active ) }
    </Lane>
}

/**
 * Horizons: the default recipe (rolling lanes, each family once by its soonest open member's date).
 * Subtasks fold into their parent's card; a card dated by a subtask names it, and moving the card moves that subtask.
 * /horizons/:project_id scopes the board to a project and its subprojects; the shorthand filter (?q=) narrows it further.
 * Reschedule by dragging (live accept/refuse preview), the card's Move button, or M on a focused card.
 */
export default function HorizonsPage() {

    const store = use_store()
    const tasks = use_tasks()
    const index = use_family_index()
    const { today, on_complete, on_open } = use_task_actions()

    // The board's sort (synced) orders every lane; none = each lane's own order (Today by priority, the rest by date)
    const [ sort, set_sort ] = use_sort( `horizons` )
    const recipe = useMemo( () => ( { ...default_horizons_recipe(), sort } ), [ sort ] )
    const ctx = useMemo( () => ( { today } ), [ today ] )

    const { project_id } = useParams()
    const { project, ids } = use_project_scope( project_id )
    const in_scope = useMemo( () => project_id && !ids ? [] : tasks.filter( task => !ids || ids.has( task.project_id ) ), [ tasks, ids, project_id ] ) // gone project = empty board, never everything
    const scoped = useMemo( () => open_families( index, in_scope ), [ index, in_scope ] )

    // Shorthand filter narrows the board (members first, then family dates); lanes and moves are unchanged.
    // Saved + synced: the last filter set on any device applies to every Horizons board
    const filter = use_filter( ``, { save: `horizons` } )
    const filtered = useMemo( () => filter_families( index, in_scope, filter.fn ), [ index, in_scope, filter.fn ] )
    const entry_of = useMemo( () => new Map( filtered.map( entry => [ entry.task.id, entry ] ) ), [ filtered ] )

    // The board card a task belongs to: itself, or its nearest ancestor on the board (a lane filter can show a subtask alone)
    const card_of = useCallback( id => {
        const seen = new Set()
        for( let task = index.by_id.get( id ); task && !seen.has( task.id ); task = index.by_id.get( task.parent_id ) ) {
            if( entry_of.has( task.id ) ) return entry_of.get( task.id )
            seen.add( task.id )
        }
        return null
    }, [ index, entry_of ] )

    // The tasks a card covers on the board: its head and every open, in-scope subtask the board filter lets through,
    // stopping where grouping stopped (an excluded task, or a subtask that heads its own card). `patch` = rows as they'll be
    const scope_ids = useMemo( () => new Set( in_scope.map( ( { id } ) => id ) ), [ in_scope ] )
    const members_of = useCallback( ( entries, patch = new Map() ) => {
        const seen = new Set()
        const members = []
        const walk = task => {
            if( seen.has( task.id ) ) return
            seen.add( task.id )
            members.push( { ...task, ...patch.get( task.id ) } )
            ;( index.kids.get( task.id ) || [] ).forEach( kid => {
                const row = { ...kid, ...patch.get( kid.id ) }
                if( !kid.completed_at && !kid.deleted_at && scope_ids.has( kid.id ) && filter.fn( row ) && !entry_of.has( kid.id ) ) walk( kid )
            } )
        }
        entries.forEach( ( { task } ) => walk( task ) )
        return members
    }, [ index, scope_ids, filter.fn, entry_of ] )

    // A lane filter re-groups only its own cards' members (same member-then-family rules), kept in the lane's order
    // (a picked sort judges what's shown: a subtask alone sorts by its own priority, not its hidden parent's).
    // cards = how many of the lane's board cards still show something (the tally's "N of total")
    const narrow = useCallback( ( entries, lane_fn ) => {
        const order = new Map( entries.map( ( { task }, position ) => [ task.id, position ] ) )
        const position = entry => order.get( card_of( entry.task.id )?.task.id ) ?? Infinity
        const by_sort = sorter( sort )
        const kept = filter_families( index, members_of( entries ), lane_fn )
            .sort( ( a, b ) => sort ? by_sort( a.place, b.place ) : position( a ) - position( b ) )
        return { entries: kept, cards: new Set( kept.map( position ) ).size }
    }, [ index, members_of, card_of, sort ] )
    const lane_fns = useRef( {} )

    // Lanes read each family's date (entry.place), then hold the entries back
    const { lanes, outside } = useMemo( () => distribute( filtered.map( ( { place } ) => place ), recipe, ctx ), [ filtered, recipe, ctx ] )
    const board = useMemo( () => [ ...lanes, { ...SOMEDAY, tasks: outside } ].map( lane => ( { ...lane, tasks: lane.tasks.map( ( { id } ) => entry_of.get( id ) ) } ) ), [ lanes, outside, entry_of ] )

    const [ dragging_id, set_dragging ] = useState( null )
    const [ over, set_over ] = useState( null )
    const [ moving_id, set_moving ] = useState( null )
    const [ shown, set_shown ] = useState( {} )

    const verdict_for = ( entry, lane ) => move_family( index, entry, lane.id, recipe, ctx )

    // Moves what dated the card: the subtask(s) on its soonest date (named in the toast), else the task itself
    const try_move = ( entry, lane ) => {
        const result = verdict_for( entry, lane )
        if( result.refused ) return toast( result.reason )
        store.transaction( () => result.moves.forEach( ( { id, patch } ) => update_task( store, id, patch ) ) )
        const [ first, ...rest ] = result.moves.filter( ( { id } ) => id !== entry.task.id )
        // Judged on the rows as the move leaves them (a drop rewrites dates), through the same rules the lane renders with
        const lane_fn = lane_fns.current[ lane.id ]
        const patched = lane_fn && members_of( [ entry ], new Map( result.moves.map( ( { id, patch } ) => [ id, patch ] ) ) ).filter( filter.fn )
        const hidden = lane_fn && !filter_families( index, patched, lane_fn ).length ? ` (hidden by its filter)` : ``
        toast( first ? `Moved “${ plain_text( first.title ) }”${ rest.length ? ` + ${ rest.length } more` : `` } to ${ lane.name }${ hidden }` : `Moved to ${ lane.name }${ hidden }` )
    }

    // Drag and Move hold an id, read live at use: a sync landing mid-gesture can't aim a write at a stale subtask.
    // A board card moves as a family; a subtask a lane filter shows alone moves itself (and what's below it), as seen
    const entry_for = useCallback( id => {
        if( entry_of.has( id ) ) return entry_of.get( id )
        const task = index.by_id.get( id )
        return task && card_of( id ) ? family_of( index, task ) : null
    }, [ index, entry_of, card_of ] )
    const dragging = dragging_id && entry_for( dragging_id )
    const moving = moving_id && entry_for( moving_id )

    // Stable handlers so memoized cards don't re-render on every drag frame
    const on_move = useCallback( task => set_moving( task.id ), [] )
    const on_drag_start = useCallback( event => {
        const card = event.currentTarget
        event.dataTransfer.effectAllowed = `move`
        event.dataTransfer.setData( `text/plain`, card.dataset.taskId )
        set_dragging( card.dataset.taskId )
    }, [] )

    // The Move key (m by default, rebindable) on any focused card opens the Move command
    const move_key = use_app_store( state => state.keymap.move )
    const on_page_key = event => {
        const combo = combo_of( event )
        if( !combo || combo !== move_key ) return
        if( /input|textarea|select/i.test( event.target.tagName ) ) return
        // An unfolded subtask moves its family card: walk up to the nearest card on the board (else a card a lane filter shows alone)
        const own = event.target.closest?.( `[data-family-id]` )
        let family = own
        while( family && !entry_of.has( family.dataset.familyId ) ) family = family.parentElement?.closest( `[data-family-id]` )
        const id = ( family ?? own )?.dataset.familyId
        if( !id || !entry_for( id ) ) return
        event.preventDefault()
        set_moving( id )
    }

    const verdict_of = lane => dragging ? verdict_for( dragging, lane ) : null

    return <div onKeyDown={ on_page_key }>
        <Page title={ project ? `Horizons · ${ project.name }` : `Horizons` } wide actions={ <><SortButton sort={ sort } on_sort={ set_sort } /><FilterButton filter={ filter } /></> }>
            { project && <Scope>{ project.path.replaceAll( `/`, ` / ` ) } and its subprojects · <Link to={ `/projects/${ project.id }` }>Task list</Link> · <Link to="/horizons">All projects</Link></Scope> }
            { project_id && !project && <Scope>That project no longer exists. <Link to="/horizons">All projects</Link></Scope> }
            <FilterBar filter={ filter } shown={ filtered.length } total={ scoped.length } />
            { scoped.length > 0 && !filtered.length && <Scope>Nothing on the board matches “{ filter.q }”. <button type="button" className="link" onClick={ () => {
                filter.set_q( filter.fallback )
                filter.commit()
            } }
            >Clear filter</button></Scope> }
            <FamilyIndex.Provider value={ index }><Board>
                { board.map( lane => {
                    const verdict = over === lane.id ? verdict_of( lane ) : null
                    const limit = shown[ lane.id ] || PAGE
                    return <HorizonLane key={ lane.id } lane={ lane } narrow={ narrow } lane_fns={ lane_fns }
                        data-drop={ verdict ? verdict.refused ? `refused` : `ok` : undefined }
                        onDragOver={ event => {
                            event.preventDefault()
                            if( over !== lane.id ) set_over( lane.id )
                        } }
                        onDragLeave={ event => !event.currentTarget.contains( event.relatedTarget ) && set_over( null ) }
                        onDragEnd={ () => {
                            set_dragging( null )
                            set_over( null )
                        } }
                        onDrop={ event => {
                            event.preventDefault()
                            if( dragging ) try_move( dragging, lane )
                            set_dragging( null )
                            set_over( null )
                        } }
                    >
                        { ( entries, narrowed ) => <>
                            { verdict?.refused && <p className="refusal" role="status">{ verdict.reason }</p> }
                            { entries.slice( 0, limit ).map( entry => <FamilyCard key={ entry.task.id } entry={ entry } today={ today } draggable
                                on_complete={ on_complete } on_open={ on_open } on_move={ on_move } on_drag_start={ on_drag_start }
                            /> ) }
                            { entries.length > limit && <button className="more" onClick={ () => set_shown( { ...shown, [ lane.id ]: limit + PAGE * 4 } ) }>
                                Show { Math.min( PAGE * 4, entries.length - limit ) } more
                            </button> }
                            { !entries.length && <p className="empty">{ narrowed && lane.tasks.length ? `Nothing here matches this lane's filter.` : `Nothing here.` }</p> }
                        </> }
                    </HorizonLane>
                } ) }
            </Board></FamilyIndex.Provider>

        </Page>

        { moving && <Mover onClick={ () => set_moving( null ) } onKeyDown={ event => event.key === `Escape` && set_moving( null ) }>
            <div role="menu" aria-label={ `Move ${ plain_text( moving.task.title ) }` } onClick={ event => event.stopPropagation() }>
                <p>Move “{ plain_text( moving.cause?.title || moving.task.title ) }” to…</p>
                { board.map( ( lane, position ) => {
                    const verdict = verdict_for( moving, lane )
                    return <button key={ lane.id } role="menuitem" autoFocus={ position === 0 } aria-disabled={ !!verdict.refused }
                        onClick={ () => {
                            if( verdict.refused ) return toast( verdict.reason )
                            try_move( moving, lane )
                            set_moving( null )
                        } }
                    >
                        { lane.name } { verdict.refused && <small>{ verdict.reason }</small> }
                    </button>
                } ) }
            </div>
        </Mover> }
    </div>
}
