import { describe, expect, it } from 'vitest'
import { compile_search } from '../src/index.js'

// Tuesday
const today = `2026-11-24`
const projects = [ { id: `w`, name: `Work` }, { id: `c`, name: `Clients`, parent_id: `w` }, { id: `h`, name: `Home` } ]
const labels = [ `sensitive`, `call` ]

const tasks = [
    { id: `a`, title: `Pitch deck`, project_id: `c`, priority: 2, scheduled: `2026-11-25` },
    { id: `b`, title: `Team lunch`, project_id: `w`, deadline: `2026-11-30` },
    { id: `c`, title: `Call bank`, labels: [ `sensitive` ], priority: 1 },
    { id: `d`, title: `Taxes`, labels: [ `sensitive` ], priority: 3, deadline: `2026-12-03` },
    { id: `e`, title: `Fix fence`, project_id: `h`, scheduled: `2026-12-02`, notes: `Bring the drill` },
    { id: `f`, title: `Café visit`, labels: [ `sensitive` ], priority: 4 },
    { id: `g`, title: `Standup`, scheduled: `2026-11-26`, time: `09:00`, recur: { freq: `week` } },
    { id: `h`, title: `Form A`, deadline: `2026-11-25`, deadline_time: `15:00` },
    { id: `i`, title: `Form B`, deadline: `2026-11-25`, deadline_time: `18:00` },
]

const find = query => tasks.filter( compile_search( query, { today, projects, labels } ).fn ).map( ( { id } ) => id )

describe( `compile_search`, () => {

    it( `#project includes subprojects; by <date> = deadline on or before`, () => {
        expect( find( `#work` ) ).toEqual( [ `a`, `b` ] )
        expect( find( `#work by next week` ) ).toEqual( [ `b` ] )
        expect( find( `by tom 16` ) ).toEqual( [ `h` ] )
        expect( find( `by tom` ) ).toEqual( [ `h`, `i` ] )
    } )

    it( `times and repeats are real constraints, not ignored tokens`, () => {
        expect( find( `at 9` ) ).toEqual( [ `g` ] )
        expect( find( `every week` ) ).toEqual( [ `g` ] )
    } )

    it( `a date matches that day, a week phrase the whole week; priorities combine`, () => {
        expect( find( `tomorrow p2` ) ).toEqual( [ `a` ] )
        expect( find( `tomorrow p1` ) ).toEqual( [] )
        expect( find( `next week` ) ).toEqual( [ `b`, `d`, `e` ] )
        expect( find( `in 1 week` ) ).toEqual( [] ) // one day (Dec 1), not the whole week
        expect( find( `on 2 dec` ) ).toEqual( [ `e` ] )
    } )

    it( `@label + several priorities = any of them`, () => {
        expect( find( `@sensitive p1 p2 p4` ) ).toEqual( [ `c`, `f` ] )
    } )

    it( `leftover words search title and notes, accent-insensitive; unknown names match nothing`, () => {
        expect( find( `drill` ) ).toEqual( [ `e` ] )
        expect( find( `cafe` ) ).toEqual( [ `f` ] )
        expect( find( `#Nowhere` ) ).toEqual( [] )
        expect( compile_search( `  `, { today } ).empty ).toBe( true )
    } )

    it( `has: checks a field; ! flips any term`, () => {
        expect( find( `has:deadline` ) ).toEqual( [ `b`, `d`, `h`, `i` ] )
        expect( find( `!has:deadline has:project` ) ).toEqual( [ `a`, `e` ] )
        expect( find( `has:due !has:project` ) ).toEqual( [ `g` ] )
        expect( find( `has:label` ) ).toEqual( [ `c`, `d`, `f` ] )
        expect( find( `has:time` ) ).toEqual( [ `g`, `h`, `i` ] )
        expect( find( `has:notes` ) ).toEqual( [ `e` ] )
        expect( find( `has:date` ) ).toEqual( find( `has:due` ) )
        expect( find( `has:nonsense` ) ).toEqual( [] )
    } )

    it( `!#project, !@label, !recurring, !word`, () => {
        expect( find( `!#work has:project` ) ).toEqual( [ `e` ] )
        expect( find( `@sensitive !@call` ) ).toEqual( [ `c`, `d`, `f` ] )
        expect( find( `recurring` ) ).toEqual( [ `g` ] )
        expect( find( `!recurring has:time` ) ).toEqual( [ `h`, `i` ] )
        expect( find( `form !b` ) ).toEqual( [ `h` ] )
        expect( find( `has:deadline !by next week` ) ).toEqual( [ `d` ] )
    } )

    it( `!1 stays priority 1; !!1 and !p1 negate it; plain priorities still OR`, () => {
        expect( find( `!1` ) ).toEqual( [ `c` ] )
        expect( find( `@sensitive !!1` ) ).toEqual( [ `d`, `f` ] )
        expect( find( `@sensitive !p1 !p3` ) ).toEqual( [ `f` ] )
        expect( find( `p1 p2 !@sensitive` ) ).toEqual( [ `a` ] )
    } )

    it( `spans mark the ! separately; terms counts constraints`, () => {
        const { spans, terms, empty } = compile_search( `!#work has:due tea`, { today, projects, labels } )
        const typed = spans.map( ( { type, start, end } ) => [ type, start, end ] ).sort( ( a, b ) => a[ 1 ] - b[ 1 ] )
        expect( typed ).toEqual( [ [ `not`, 0, 1 ], [ `project`, 1, 6 ], [ `filter`, 7, 14 ] ] )
        expect( terms ).toBe( 3 )
        expect( empty ).toBe( false )
        expect( compile_search( `!has:due`, { today } ).empty ).toBe( false )
    } )
} )
