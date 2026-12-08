// Families: a task plus its subtasks, shown as one card in grouped views (Triage, Horizons, project lists).
// A family is dated by its soonest open member, so a due subtask pulls its parent into view.
// The member that set the date is the `cause`; cards name it so a placement is never a mystery.
//
// entry = { task, place, cause, done, total, parent }
//   place  - task with the family's earliest scheduled + deadline: feed it to filters, lanes and sorts
//   cause  - open descendant whose date beats the task's own (deepest wins on a tie), or null
//   done / total - direct subtasks completed / all (not deleted)
//   parent - live parent row when the task shows without it (breadcrumb), else null

import { move } from './recipes.js'

const is_open = ( { completed_at, deleted_at } ) => !completed_at && !deleted_at
const soonest_of = ( { scheduled, deadline } ) => [ scheduled, deadline ].filter( Boolean ).sort()[ 0 ] || null
const earliest = ( dates ) => dates.filter( Boolean ).sort()[ 0 ] || null

/**
 * Lookup tables for parent / child walks; build once per task list
 * @param {object[]} tasks - all rows (deleted ones are skipped)
 * @returns {{ by_id: Map<string, object>, kids: Map<string, object[]> }}
 */
export const family_index = tasks => {

    const by_id = new Map()
    const kids = new Map()

    tasks.forEach( task => {
        if( task.deleted_at ) return
        by_id.set( task.id, task )
        if( !task.parent_id ) return
        if( !kids.has( task.parent_id ) ) kids.set( task.parent_id, [] )
        kids.get( task.parent_id ).push( task )
    } )

    return { by_id, kids }
}

/**
 * Open descendants, depth-first, each with its depth. Loop-safe (a merged reparent can't hang the UI).
 * Completed subtasks end the walk: their own subtasks don't date the family.
 * @param {ReturnType<typeof family_index>} index
 * @param {string} id
 * @returns {Array<{ task: object, depth: number }>}
 */
export const open_descendants = ( index, id ) => {

    const seen = new Set( [ id ] )
    const walk = ( parent_id, depth ) => ( index.kids.get( parent_id ) || [] ).flatMap( task => {
        if( seen.has( task.id ) || !is_open( task ) ) return []
        seen.add( task.id )
        return [ { task, depth }, ...walk( task.id, depth + 1 ) ]
    } )

    return walk( id, 1 )
}

// Live parent row, if any
const parent_of = ( index, task ) => task.parent_id && index.by_id.get( task.parent_id ) || null

/**
 * One task as a family card
 * @param {ReturnType<typeof family_index>} index
 * @param {object} task
 * @param {{ crumb?: boolean }} [options] - crumb: false inside an unfolded parent (it's right above)
 * @returns {object} entry (see top of file)
 */
export const family_of = ( index, task, { crumb = true } = {} ) => {

    const members = open_descendants( index, task.id )
    const kids = index.kids.get( task.id ) || []
    const all = [ task, ...members.map( ( { task } ) => task ) ]

    // Soonest descendant that beats the task's own soonest date; deeper wins ties (it's the real reason)
    const own = soonest_of( task )
    const cause = members
        .filter( ( { task } ) => soonest_of( task ) && ( !own || soonest_of( task ) < own ) )
        .sort( ( a, b ) => soonest_of( a.task ).localeCompare( soonest_of( b.task ) ) || b.depth - a.depth )[ 0 ]?.task || null

    return {
        task,
        place: {
            ...task,
            scheduled: earliest( all.map( ( { scheduled } ) => scheduled ) ),
            deadline: earliest( all.map( ( { deadline } ) => deadline ) ),
        },
        cause,
        done: kids.filter( ( { completed_at } ) => completed_at ).length,
        total: kids.length,
        parent: crumb ? parent_of( index, task ) : null,
    }
}

/**
 * A task shown alone (Search, labels): breadcrumb to its parent, no grouping
 * @param {ReturnType<typeof family_index>} index
 * @param {object} task
 * @returns {object} entry with place = task
 */
export const flat_entry = ( index, task ) => ( { task, place: task, cause: null, done: 0, total: 0, parent: parent_of( index, task ) } )

/**
 * Group a set of tasks into families: a member whose parent is also a member folds into it.
 * Members whose parents sit outside the set head their own family (with a breadcrumb).
 * @param {ReturnType<typeof family_index>} index
 * @param {object[]} members - the view's candidates (open, in scope)
 * @returns {object[]} entries, unsorted
 */
export const group_families = ( index, members ) => {

    const ids = new Set( members.map( ( { id } ) => id ) )

    // Head = no member above it. A parent loop entirely inside the set would hide everyone: its smallest id heads it
    const is_head = task => {
        const chain = [ task.id ]
        let at = task
        while( at.parent_id && ids.has( at.parent_id ) ) {
            if( chain.includes( at.parent_id ) ) return `${ task.id }` === chain.map( String ).sort()[ 0 ]
            chain.push( at.parent_id )
            at = index.by_id.get( at.parent_id ) || {}
        }
        return chain.length === 1
    }

    return members.filter( is_head ).map( task => family_of( index, task ) )
}

/**
 * Open direct subtasks for an unfolded card, soonest family date first
 * @param {ReturnType<typeof family_index>} index
 * @param {string} id
 * @returns {object[]} entries without breadcrumbs
 */
export const open_children = ( index, id ) => ( index.kids.get( id ) || [] )
    .filter( is_open )
    .map( task => family_of( index, task, { crumb: false } ) )
    .sort( ( a, b ) => ( soonest_of( a.place ) || `9999` ).localeCompare( soonest_of( b.place ) || `9999` ) || ( a.task.created_at || 0 ) - ( b.task.created_at || 0 ) )

/**
 * Dropping a family on a lane moves what set its date: the cause subtask, else the task itself.
 * Refused when another member would still hold the family in an earlier lane.
 * @param {ReturnType<typeof family_index>} index
 * @param {object} entry - from group_families / family_of
 * @param {string|null} lane_id
 * @param {object} recipe
 * @param {object} ctx - as distribute
 * @returns {{ id: string, title: string, patch: object } | { refused: true, reason: string }} empty patch = already there
 */
export const move_family = ( index, entry, lane_id, recipe, ctx ) => {

    // Already in that lane: nothing to do
    const here = move( entry.place, lane_id, recipe, ctx )
    if( here.refused || !Object.keys( here.patch ).length ) return here.refused ? here : { id: entry.task.id, title: entry.task.title, patch: {} }

    const target = entry.cause || entry.task
    const result = move( target, lane_id, recipe, ctx )
    if( result.refused ) return result

    // Would the family land there once the target moves?
    const patched = { ...index, by_id: new Map( index.by_id ).set( target.id, { ...target, ...result.patch } ) }
    patched.kids = new Map( [ ...index.kids ].map( ( [ id, kids ] ) => [ id, kids.map( kid => kid.id === target.id ? { ...kid, ...result.patch } : kid ) ] ) )
    const task = target === entry.task ? { ...entry.task, ...result.patch } : entry.task
    const after = family_of( patched, task )
    const check = move( after.place, lane_id, recipe, ctx )
    if( check.refused ) return check
    if( Object.keys( check.patch ).length ) {
        const holder = after.cause || task
        return { refused: true, reason: `“${ holder.title }” keeps it earlier` }
    }

    return { id: target.id, title: target.title, patch: result.patch }
}
