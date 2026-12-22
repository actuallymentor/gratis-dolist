import { describe, expect, it } from 'vitest'
import { default_horizons_recipe, distribute, family_index, family_of, flat_entry, group_families, move_family, open_children, sorter } from '../src/index.js'

// Tuesday
const ctx = { today: `2026-11-24` }
const recipe = default_horizons_recipe()

const tasks = [
    { id: `p`, title: `Plan offsite`, deadline: `2026-12-20` },
    { id: `venue`, title: `Book venue`, parent_id: `p`, scheduled: `2026-11-27` },
    { id: `agenda`, title: `Draft agenda`, parent_id: `p` },
    { id: `invites`, title: `Send invites`, parent_id: `p`, scheduled: `2026-11-25`, completed_at: 1 },
    { id: `call`, title: `Call hotel`, parent_id: `agenda`, scheduled: `2026-11-27` },
    { id: `gone`, title: `Gone`, parent_id: `p`, deleted_at: 1, scheduled: `2026-11-24` },
    { id: `solo`, title: `Solo` },
]
const index = family_index( tasks )
const by = id => tasks.find( task => task.id === id )
const ids = list => list.map( ( { task, id } ) => task?.id ?? id )

describe( `family_of`, () => {

    it( `dates the family by its soonest open member and names it (deepest on a tie)`, () => {
        const entry = family_of( index, by( `p` ) )
        expect( entry.place.scheduled ).toBe( `2026-11-27` )
        expect( entry.place.deadline ).toBe( `2026-12-20` )
        expect( entry.cause.id ).toBe( `call` )
        expect( [ entry.done, entry.total ] ).toEqual( [ 1, 3 ] )
        expect( entry.parent ).toBeNull()
    } )

    it( `has no cause when the task's own date is soonest`, () => {
        const entry = family_of( index, { ...by( `p` ), scheduled: `2026-11-25` } )
        expect( entry.cause ).toBeNull()
    } )

    it( `carries a breadcrumb to a live parent`, () => {
        expect( family_of( index, by( `agenda` ) ).parent.id ).toBe( `p` )
        expect( family_of( index, by( `agenda` ), { crumb: false } ).parent ).toBeNull()
        expect( flat_entry( index, by( `call` ) ).parent.id ).toBe( `agenda` )
    } )

    it( `survives a parent loop`, () => {
        const loop = family_index( [ { id: `a`, parent_id: `b`, title: `A` }, { id: `b`, parent_id: `a`, title: `B`, scheduled: `2026-11-30` } ] )
        expect( family_of( loop, loop.by_id.get( `a` ) ).cause.id ).toBe( `b` )
    } )

} )

describe( `group_families`, () => {

    it( `folds members into their parents, orphans head their own family`, () => {
        const open = tasks.filter( task => !task.completed_at && !task.deleted_at )
        expect( ids( group_families( index, open ) ) ).toEqual( [ `p`, `solo` ] )
        expect( ids( group_families( index, open.filter( task => task.id !== `p` ) ) ) ).toEqual( [ `venue`, `agenda`, `solo` ] )
    } )

    it( `keeps one head for a parent loop inside the set`, () => {
        const rows = [ { id: `a`, parent_id: `b` }, { id: `b`, parent_id: `a` } ]
        expect( ids( group_families( family_index( rows ), rows ) ) ).toEqual( [ `a` ] )
        // a task hanging off a loop sits under the loop's head, never twice
        const hang = [ { id: `c`, parent_id: `d` }, { id: `d`, parent_id: `e` }, { id: `e`, parent_id: `d` } ]
        expect( ids( group_families( family_index( hang ), hang ) ) ).toEqual( [ `d` ] )
    } )

} )

describe( `open_children`, () => {

    it( `lists open direct subtasks, soonest first, without breadcrumbs`, () => {
        const kids = open_children( index, `p` )
        expect( ids( kids ) ).toEqual( [ `venue`, `agenda` ] )
        expect( kids[ 1 ].cause.id ).toBe( `call` )
        expect( kids.every( ( { parent } ) => !parent ) ).toBe( true )
    } )

} )

describe( `Horizons with families`, () => {

    const entries = group_families( index, tasks.filter( task => !task.completed_at && !task.deleted_at ) )

    it( `places a family in the lane of its soonest member`, () => {
        const { lanes } = distribute( entries.map( ( { place } ) => place ), recipe, ctx )
        expect( lanes.find( ( { id } ) => id === `week` ).tasks.map( ( { id } ) => id ) ).toEqual( [ `p` ] )
    } )

    it( `moving a family moves its cause`, () => {
        const solo_index = family_index( tasks.filter( ( { id } ) => id !== `call` ) )
        const entry = family_of( solo_index, by( `p` ) )
        const result = move_family( solo_index, entry, `today`, recipe, ctx )
        expect( result ).toEqual( { moves: [ { id: `venue`, title: `Book venue`, patch: { scheduled: `2026-11-24` } } ] } )
    } )

    it( `refuses when another member still holds the family`, () => {
        const rows = [ { id: `p`, title: `P` }, { id: `a`, title: `A`, parent_id: `p`, scheduled: `2026-11-24` }, { id: `b`, title: `B`, parent_id: `p`, scheduled: `2026-11-26` } ]
        const own = family_index( rows )
        const result = move_family( own, family_of( own, rows[ 0 ] ), `month`, recipe, ctx )
        expect( result ).toEqual( { refused: true, reason: `“B” keeps it earlier` } )
    } )

    it( `moves the task itself when nothing below beats it`, () => {
        const rows = [ { id: `x`, title: `X`, scheduled: `2026-11-26` }, { id: `y`, parent_id: `x`, scheduled: `2026-12-15` } ]
        const own = family_index( rows )
        const result = move_family( own, family_of( own, rows[ 0 ] ), `today`, recipe, ctx )
        expect( result ).toEqual( { moves: [ { id: `x`, title: `X`, patch: { scheduled: `2026-11-24` } } ] } )
    } )

    it( `is a no-op when already there`, () => {
        expect( move_family( index, family_of( index, by( `p` ) ), `week`, recipe, ctx ) ).toEqual( { moves: [] } )
    } )

    it( `moves twins on the soonest date together`, () => {
        // venue + call are both Fri: both move
        const result = move_family( index, family_of( index, by( `p` ) ), `month`, recipe, ctx )
        expect( result.moves.map( ( { id } ) => id ) ).toEqual( [ `venue`, `call` ] )
    } )

    it( `names the member whose deadline pins the family`, () => {
        const rows = [ { id: `p`, title: `P`, scheduled: `2026-11-25` }, { id: `k`, title: `K`, parent_id: `p`, deadline: `2026-11-27` } ]
        const own = family_index( rows )
        expect( move_family( own, family_of( own, rows[ 0 ] ), `quarter`, recipe, ctx ).reason ).toMatch( /^“K”’s deadline/ )
    } )

} )

describe( `sorting families`, () => {

    it( `pairs a subtask's date with its own time, not the parent's`, () => {
        const rows = [
            { id: `p`, scheduled: `2026-11-27`, time: `09:00`, deadline: `2026-11-30`, deadline_time: `09:00` },
            { id: `kid`, parent_id: `p`, scheduled: `2026-11-25`, time: `17:00`, deadline: `2026-11-28`, deadline_time: `17:00` },
            { id: `noon`, scheduled: `2026-11-25`, time: `12:00`, deadline: `2026-11-28`, deadline_time: `12:00` },
        ]
        const places = group_families( family_index( rows ), rows ).map( ( { place } ) => place )
        expect( places[ 0 ].time ).toBe( `09:00` ) // filters still read the parent's own
        for( const sort of [ `due`, `deadline` ] ) expect( ids( [ ...places ].sort( sorter( sort ) ) ) ).toEqual( [ `noon`, `p` ] )
    } )
} )
