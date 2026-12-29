import { compare_plain, default_horizons_recipe, distribute, flat_entry, group_families, sorter } from '@dolist/core'
import { project_parents, project_subtree } from '@dolist/store'

// Open = not completed, not deleted (subtasks included: grouped views fold them into their parent's card)
const is_open = ( { completed_at, deleted_at } ) => !completed_at && !deleted_at

const by_soonest = ( a, b ) => {
    const soonest = ( { scheduled, deadline } ) => [ scheduled, deadline ].filter( Boolean ).sort()[ 0 ] || `9999`
    return compare_plain( soonest( a ), soonest( b ) ) || ( a.priority || 5 ) - ( b.priority || 5 ) || ( a.created_at || 0 ) - ( b.created_at || 0 )
}

// Open tasks grouped into families (Horizons input; lanes read entry.place)
export const open_families = ( index, tasks ) => group_families( index, tasks.filter( is_open ) )

// Family entries soonest first, by the family's date (a due subtask sorts its parent)
const by_place = ( a, b ) => by_soonest( a.place, b.place )

/**
 * Families of the open tasks that pass a filter (compile_search fn).
 * Members are filtered first, so a matching subtask shows (with a breadcrumb) even when its parent doesn't match;
 * then each family is checked on its family dates, so a dated subtask still dates its parent (`!has:due` drops it)
 * @param {object} index - family_index of all tasks
 * @param {object[]} tasks
 * @param {( task: object ) => boolean} fn
 * @returns {object[]} family entries, soonest first
 */
export const filter_families = ( index, tasks, fn ) => group_families( index, tasks.filter( task => is_open( task ) && fn( task ) ) )
    .filter( ( { place } ) => fn( place ) )
    .sort( by_place )

// Triage: the filter over every open family
export const triage_tasks = filter_families

/* ---------------------------------------------------------------------------
   Horizons
--------------------------------------------------------------------------- */

// Everything no rolling lane takes (undated, or further out than a quarter); dropping here clears the date
const SOMEDAY = { id: `outside`, name: `Someday` }

/**
 * The Horizons board of some tasks: lanes of family entries behind a filter. Pure, so the server reads the same board as
 * the apps (use_board adds moving cards)
 * @param {object} index - family_index of all tasks
 * @param {object[]} tasks - in scope
 * @param {{ fn: ( task: object ) => boolean, sort?: string, today: string }} options - as in use_board
 */
export const horizons_board = ( index, tasks, { fn, sort, today } ) => {

    const filtered = filter_families( index, tasks, fn )
    const entry_of = new Map( filtered.map( entry => [ entry.task.id, entry ] ) )
    const scope_ids = new Set( tasks.map( ( { id } ) => id ) )

    // The board card a task belongs to: itself, or its nearest ancestor on the board (a lane filter can show a subtask alone)
    const card_of = id => {
        const seen = new Set()
        for( let task = index.by_id.get( id ); task && !seen.has( task.id ); task = index.by_id.get( task.parent_id ) ) {
            if( entry_of.has( task.id ) ) return entry_of.get( task.id )
            seen.add( task.id )
        }
        return null
    }

    // The tasks a card covers on the board: its head and every open, in-scope subtask the board filter lets through,
    // stopping where grouping stopped (an excluded task, or a subtask that heads its own card). `patch` = rows as they'll be
    const members_of = ( entries, patch = new Map() ) => {
        const seen = new Set()
        const members = []
        const walk = task => {
            if( seen.has( task.id ) ) return
            seen.add( task.id )
            members.push( { ...task, ...patch.get( task.id ) } )
            ;( index.kids.get( task.id ) || [] ).forEach( kid => {
                const row = { ...kid, ...patch.get( kid.id ) }
                if( is_open( kid ) && scope_ids.has( kid.id ) && fn( row ) && !entry_of.has( kid.id ) ) walk( kid )
            } )
        }
        entries.forEach( ( { task } ) => walk( task ) )
        return members
    }

    // A lane filter re-groups only its own cards' members (same member-then-family rules), kept in the lane's order
    // (a picked sort judges what's shown: a subtask alone sorts by its own priority, not its hidden parent's).
    // cards = how many of the lane's board cards still show something (the tally's "N of total")
    const narrow = ( entries, lane_fn ) => {
        const order = new Map( entries.map( ( { task }, position ) => [ task.id, position ] ) )
        const position = entry => order.get( card_of( entry.task.id )?.task.id ) ?? Infinity
        const by_sort = sorter( sort )
        const kept = filter_families( index, members_of( entries ), lane_fn )
            .sort( ( a, b ) => sort ? by_sort( a.place, b.place ) : position( a ) - position( b ) )
        return { entries: kept, cards: new Set( kept.map( position ) ).size }
    }

    const { lanes, outside } = distribute( filtered.map( ( { place } ) => place ), { ...default_horizons_recipe(), sort }, { today } )
    const board = [ ...lanes, { ...SOMEDAY, tasks: outside } ].map( lane => ( { ...lane, tasks: lane.tasks.map( ( { id } ) => entry_of.get( id ) ) } ) )

    return { filtered, entry_of, card_of, members_of, narrow, board }
}

/* ---------------------------------------------------------------------------
   Projects: nested by parent_id
--------------------------------------------------------------------------- */

/**
 * Projects depth-first (children after their parent, by name), each with depth and `path` (Work/Clients)
 * @param {object[]} projects - live rows, sorted by name
 * @returns {Array<object & { depth: number, path: string }>}
 */
export const project_tree = projects => {
    const parent_of = project_parents( projects )
    const children = parent_id => projects.filter( ( { id } ) => parent_of.get( id ) === parent_id )
    const walk = ( parent_id, depth, prefix ) => children( parent_id ).flatMap( project => {
        const path = prefix ? `${ prefix }/${ project.name }` : project.name
        return [ { ...project, depth, path }, ...walk( project.id, depth + 1, path ) ]
    } )
    return walk( null, 0, `` )
}

/**
 * A project and all its subprojects
 * @param {object[]} projects
 * @param {string} id
 * @returns {Set<string>}
 */
export const subtree_ids = project_subtree

// Open tasks in a project or any of its subprojects (scope before grouping)
export const project_scope = ( tasks, ids ) => tasks.filter( task => ids.has( task.project_id ) )

/**
 * A depth-first project tree minus the descendants of folded projects
 * @param {Array<{ id: string, depth: number }>} tree - from project_tree
 * @param {( id: string ) => boolean} is_folded
 * @returns {Array<object & { has_children: boolean }>}
 */
export const visible_tree = ( tree, is_folded ) => {
    let fold_depth = Infinity
    return tree.flatMap( ( project, index ) => {
        if( project.depth > fold_depth ) return []
        fold_depth = is_folded( project.id ) ? project.depth : Infinity
        return [ { ...project, has_children: tree[ index + 1 ]?.depth > project.depth } ]
    } )
}

// Open tasks carrying a label, each on its own (subtasks show a breadcrumb to their parent)
export const label_tasks = ( index, tasks, name ) => tasks.filter( task => is_open( task ) && task.labels?.includes( name ) ).sort( by_soonest ).map( task => flat_entry( index, task ) )
