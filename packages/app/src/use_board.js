import { useCallback, useMemo, useRef } from 'react'
import { default_horizons_recipe, family_of, move_family, plain_text } from '@dolist/core'
import { update_task } from '@dolist/store'
import { use_store, use_tasks } from '@dolist/store/react'
import { filter_families, horizons_board, open_families } from './selectors.js'
import { use_family_index } from './use_family_index.js'
import { use_project_scope } from './use_project_scope.js'

/**
 * The Horizons board: rolling lanes of family entries, narrowed by a filter, plus the rules for moving a card.
 * Lanes read each family's soonest date (entry.place).
 * @param {object} options
 * @param {string} [options.project_id] - scope to a project and its subprojects
 * @param {( task: object ) => boolean} options.fn - the board filter
 * @param {string} [options.sort] - core sort id; none = each lane's own order (Today by priority, the rest by date)
 * @param {string} options.today
 * @param {( message: string ) => void} options.notify - toast
 */
export const use_board = ( { project_id, fn, sort, today, notify } ) => {

    const store = use_store()
    const tasks = use_tasks()
    const index = use_family_index()
    const recipe = useMemo( () => ( { ...default_horizons_recipe(), sort } ), [ sort ] )
    const ctx = useMemo( () => ( { today } ), [ today ] )

    const { project, ids } = use_project_scope( project_id )
    const in_scope = useMemo( () => project_id && !ids ? [] : tasks.filter( task => !ids || ids.has( task.project_id ) ), [ tasks, ids, project_id ] ) // gone project = empty board, never everything
    const scoped = useMemo( () => open_families( index, in_scope ), [ index, in_scope ] )

    // The filter narrows the board (members first, then family dates); lanes and moves are unchanged
    const { filtered, entry_of, card_of, members_of, narrow, board } = useMemo( () => horizons_board( index, in_scope, { fn, sort, today } ), [ index, in_scope, fn, sort, today ] )

    // lane id → active lane filter fn, kept current by the lanes themselves (a move's toast reads it)
    const lane_fns = useRef( {} )

    // Drag and Move hold an id, read live at use: a sync landing mid-gesture can't aim a write at a stale subtask.
    // A board card moves as a family; a subtask a lane filter shows alone moves itself (and what's below it), as seen
    const entry_for = useCallback( id => {
        if( entry_of.has( id ) ) return entry_of.get( id )
        const task = index.by_id.get( id )
        return task && card_of( id ) ? family_of( index, task ) : null
    }, [ index, entry_of, card_of ] )

    const verdict_for = ( entry, lane ) => move_family( index, entry, lane.id, recipe, ctx )

    // Moves what dated the card: the subtask(s) on its soonest date (named in the toast), else the task itself
    const try_move = ( entry, lane ) => {
        const result = verdict_for( entry, lane )
        if( result.refused ) return notify( result.reason )
        store.transaction( () => result.moves.forEach( ( { id, patch } ) => update_task( store, id, patch ) ) )
        const [ first, ...rest ] = result.moves.filter( ( { id } ) => id !== entry.task.id )
        // Judged on the rows as the move leaves them (a drop rewrites dates), through the same rules the lane renders with
        const lane_fn = lane_fns.current[ lane.id ]
        const patched = lane_fn && members_of( [ entry ], new Map( result.moves.map( ( { id, patch } ) => [ id, patch ] ) ) ).filter( fn )
        const hidden = lane_fn && !filter_families( index, patched, lane_fn ).length ? ` (hidden by its filter)` : ``
        notify( first ? `Moved “${ plain_text( first.title ) }”${ rest.length ? ` + ${ rest.length } more` : `` } to ${ lane.name }${ hidden }` : `Moved to ${ lane.name }${ hidden }` )
    }

    return { project, index, scoped, filtered, board, entry_of, entry_for, narrow, lane_fns, verdict_for, try_move }
}
