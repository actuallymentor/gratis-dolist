// Families: a task plus its subtasks, shown as one card in grouped views (Triage, Horizons, project lists).
// A family is dated by its soonest open member, so a due subtask pulls its parent into view.
// The member that set the date is the `cause`; cards name it so a placement is never a mystery.
//
// entry = { task, place, cause, done, total, parent }
//   place  - task with the family's earliest scheduled + deadline: feed it to filters, lanes and sorts
//            (`times` = those dates' own times, for sorting; `time` stays the task's, for filters)
//   cause  - open descendant whose date beats the task's own (deepest wins on a tie), or null
//   done / total - direct subtasks completed / all (not deleted)
//   parent - live parent row when the task shows without it (breadcrumb), else null

import { compare_plain } from './dates.js'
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
    const out = []
    const walk = ( parent_id, depth ) => ( index.kids.get( parent_id ) || [] ).forEach( task => {
        if( seen.has( task.id ) || !is_open( task ) ) return
        seen.add( task.id )
        out.push( { task, depth } )
        walk( task.id, depth + 1 )
    } )

    walk( id, 1 )
    return out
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
        .sort( ( a, b ) => compare_plain( soonest_of( a.task ), soonest_of( b.task ) ) || b.depth - a.depth )[ 0 ]?.task || null

    // Each date's time comes from the members on that date, never from another day's
    const scheduled = earliest( all.map( ( { scheduled } ) => scheduled ) )
    const deadline = earliest( all.map( ( { deadline } ) => deadline ) )
    const times = {
        scheduled: scheduled && earliest( all.filter( task => task.scheduled === scheduled ).map( ( { time } ) => time ) ),
        deadline: deadline && earliest( all.filter( task => task.deadline === deadline ).map( ( { deadline_time } ) => deadline_time ) ),
    }

    return {
        task,
        place: { ...task, scheduled, deadline, times },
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
    const by_id = new Map( members.map( task => [ task.id, task ] ) )
    const in_set = id => ids.has( id ) ? by_id.get( id ) : null

    // Heads: no member above. Everything reachable below a head is covered by its card
    const heads = members.filter( task => !ids.has( task.parent_id ) )
    const covered = new Set()
    const cover = id => {
        if( covered.has( id ) ) return
        covered.add( id )
        ;( index.kids.get( id ) || [] ).forEach( kid => ids.has( kid.id ) && cover( kid.id ) )
    }
    heads.forEach( ( { id } ) => cover( id ) )

    // Leftovers sit in (or hang off) a parent loop: the loop's smallest id heads it, once
    members.filter( ( { id } ) => !covered.has( id ) ).forEach( task => {
        if( covered.has( task.id ) ) return
        const chain = []
        let at = task
        while( at && !chain.includes( at.id ) ) {
            chain.push( at.id )
            at = in_set( at.parent_id )
        }
        const loop = at ? chain.slice( chain.indexOf( at.id ) ) : chain
        const head = by_id.get( [ ...loop ].sort( ( x, y ) => compare_plain( `${ x }`, `${ y }` ) )[ 0 ] )
        heads.push( head )
        cover( head.id )
    } )

    return heads.map( task => family_of( index, task ) )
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
    .sort( ( a, b ) => compare_plain( soonest_of( a.place ) || `9999`, soonest_of( b.place ) || `9999` ) || ( a.task.created_at || 0 ) - ( b.task.created_at || 0 ) )

/**
 * Dropping a family on a lane moves what set its date: every member on the family's soonest date
 * (the cause subtask, twins included, else the task itself). Refused when another member would still hold it earlier.
 * @param {ReturnType<typeof family_index>} index
 * @param {object} entry - from group_families / family_of
 * @param {string|null} lane_id
 * @param {object} recipe
 * @param {object} ctx - as distribute
 * @returns {{ moves: Array<{ id: string, title: string, patch: object }> } | { refused: true, reason: string }} no moves = already there
 */
export const move_family = ( index, entry, lane_id, recipe, ctx ) => {

    const members = [ entry.task, ...open_descendants( index, entry.task.id ).map( ( { task } ) => task ) ]
    const place_of = list => ( {
        ...entry.task,
        scheduled: earliest( list.map( ( { scheduled } ) => scheduled ) ),
        deadline: earliest( list.map( ( { deadline } ) => deadline ) ),
    } )

    // Already there, or pinned by a member's deadline (named, since the card may not show it)
    const here = move( place_of( members ), lane_id, recipe, ctx )
    if( here.refused ) {
        const holder = members.find( task => task !== entry.task && task.deadline && task.deadline === place_of( members ).deadline && entry.task.deadline !== task.deadline )
        return holder ? { ...here, reason: here.reason.replace( /^Its deadline/, `“${ holder.title }”’s deadline` ) } : here
    }
    if( !Object.keys( here.patch ).length ) return { moves: [] }

    // Move every member on the soonest date, then check the family lands there
    const soonest = soonest_of( place_of( members ) )
    const targets = members.filter( task => soonest_of( task ) === soonest )
    const moves = []
    for( const task of targets ) {
        const result = move( task, lane_id, recipe, ctx )
        if( result.refused ) return result
        moves.push( { id: task.id, title: task.title, patch: result.patch } )
    }

    const after = members.map( task => {
        const moved = moves.find( ( { id } ) => id === task.id )
        return moved ? { ...task, ...moved.patch } : task
    } )
    const check = move( place_of( after ), lane_id, recipe, ctx )
    if( check.refused ) return check
    if( Object.keys( check.patch ).length ) {
        const [ holder ] = after.filter( task => !moves.some( ( { id } ) => id === task.id ) && soonest_of( task ) )
            .sort( ( x, y ) => compare_plain( soonest_of( x ), soonest_of( y ) ) )
        return { refused: true, reason: `“${ holder?.title ?? entry.task.title }” keeps it earlier` }
    }

    return { moves }
}
