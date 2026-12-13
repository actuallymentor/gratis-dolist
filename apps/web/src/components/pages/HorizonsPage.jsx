import { useCallback, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import styled from 'styled-components'
import toast from 'react-hot-toast'
import { default_horizons_recipe, distribute, move_family, plain_text } from '@dolist/core'
import { update_task } from '@dolist/store'
import { use_store, use_tasks } from '@dolist/store/react'
import Page from '../atoms/Page'
import FamilyCard, { FamilyIndex } from '../molecules/FamilyCard'
import FilterBar, { FilterButton } from '../molecules/FilterBar'
import { use_filter } from '../../hooks/use_filter'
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

    h2 { font: 600 .95rem var(--font-head); display: flex; justify-content: space-between; padding: .15rem .25rem .3rem }
    h2 span { color: var(--faint); font-weight: 500; font-variant-numeric: tabular-nums }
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
    const recipe = useMemo( () => default_horizons_recipe(), [] )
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
        toast( first ? `Moved “${ plain_text( first.title ) }”${ rest.length ? ` + ${ rest.length } more` : `` } to ${ lane.name }` : `Moved to ${ lane.name }` )
    }

    // Drag and Move hold an id, read live at use: a sync landing mid-gesture can't aim a write at a stale subtask
    const dragging = dragging_id && entry_of.get( dragging_id )
    const moving = moving_id && entry_of.get( moving_id )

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
        // An unfolded subtask moves its family card: walk up to the nearest card on the board
        let family = event.target.closest?.( `[data-family-id]` )
        while( family && !entry_of.has( family.dataset.familyId ) ) family = family.parentElement?.closest( `[data-family-id]` )
        if( !family ) return
        event.preventDefault()
        set_moving( family.dataset.familyId )
    }

    const verdict_of = lane => dragging ? verdict_for( dragging, lane ) : null

    return <div onKeyDown={ on_page_key }>
        <Page title={ project ? `Horizons · ${ project.name }` : `Horizons` } wide actions={ <FilterButton filter={ filter } /> }>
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
                    return <Lane key={ lane.id } aria-label={ lane.name }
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
                        <h2>{ lane.name } <span>{ lane.tasks.length }</span></h2>
                        { verdict?.refused && <p className="refusal" role="status">{ verdict.reason }</p> }
                        { lane.tasks.slice( 0, limit ).map( entry => <FamilyCard key={ entry.task.id } entry={ entry } today={ today } draggable
                            on_complete={ on_complete } on_open={ on_open } on_move={ on_move } on_drag_start={ on_drag_start }
                        /> ) }
                        { lane.tasks.length > limit && <button className="more" onClick={ () => set_shown( { ...shown, [ lane.id ]: limit + PAGE * 4 } ) }>
                            Show { Math.min( PAGE * 4, lane.tasks.length - limit ) } more
                        </button> }
                        { !lane.tasks.length && <p className="empty">Nothing here.</p> }
                    </Lane>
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
