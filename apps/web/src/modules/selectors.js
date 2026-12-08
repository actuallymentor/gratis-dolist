import { flat_entry, group_families } from '@dolist/core'
import { project_parents, project_subtree } from '@dolist/store'

// Open = not completed, not deleted (subtasks included: grouped views fold them into their parent's card)
const is_open = ( { completed_at, deleted_at } ) => !completed_at && !deleted_at

const by_soonest = ( a, b ) => {
    const soonest = ( { scheduled, deadline } ) => [ scheduled, deadline ].filter( Boolean ).sort()[ 0 ] || `9999`
    return soonest( a ).localeCompare( soonest( b ) ) || ( a.priority || 5 ) - ( b.priority || 5 ) || ( a.created_at || 0 ) - ( b.created_at || 0 )
}

// Open tasks grouped into families (Horizons input; lanes read entry.place)
export const open_families = ( index, tasks ) => group_families( index, tasks.filter( is_open ) )

// Family entries soonest first, by the family's date (a due subtask sorts its parent)
const by_place = ( a, b ) => by_soonest( a.place, b.place )

/**
 * A filter fn (compile_search) applied to family entries: it sees the family's dates (entry.place),
 * so a dated subtask dates its parent (`!has:due` drops the family)
 * @param {( task: object ) => boolean} fn
 * @returns {( entry: object ) => boolean}
 */
export const entry_filter = fn => entry => fn( entry.place )

/**
 * Triage: open families that pass a filter (compile_search fn), soonest first
 * @param {object} index - family_index of all tasks
 * @param {object[]} tasks
 * @param {( task: object ) => boolean} fn
 * @returns {object[]} family entries
 */
export const triage_tasks = ( index, tasks, fn ) => open_families( index, tasks ).filter( entry_filter( fn ) ).sort( by_place )

// Open top-level tasks (counts per project)
export const open_tasks = tasks => tasks.filter( task => is_open( task ) && !task.parent_id )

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

// Open families in a project or any of its subprojects
export const project_tasks = ( index, tasks, ids ) => open_families( index, tasks.filter( task => ids.has( task.project_id ) ) ).sort( by_place )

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
