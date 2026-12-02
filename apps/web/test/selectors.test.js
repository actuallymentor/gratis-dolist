import { describe, expect, it } from 'vitest'
import { filter_tasks, project_tree, triage_tasks, visible_tree } from '../src/modules/selectors.js'

const rows = [
    { id: `w`, name: `Work` },
    { id: `c`, name: `Clients`, parent_id: `w` },
    { id: `a`, name: `A`, parent_id: `b` },
    { id: `b`, name: `B`, parent_id: `a` },
]

describe( `project_tree`, () => {

    it( `nests depth-first with paths, and keeps both sides of a merged move loop`, () => {
        const tree = project_tree( rows )
        expect( tree.map( ( { path } ) => path ) ).toEqual( [ `Work`, `Work/Clients`, `A`, `A/B` ] ) // input order (rows arrive sorted by name)
    } )

} )

describe( `visible_tree`, () => {

    it( `hides the descendants of folded projects and flags parents`, () => {
        const tree = project_tree( rows.slice( 0, 2 ) )
        expect( visible_tree( tree, () => false ).map( ( { id, has_children } ) => [ id, has_children ] ) ).toEqual( [ [ `w`, true ], [ `c`, false ] ] )
        expect( visible_tree( tree, id => id === `w` ).map( ( { id } ) => id ) ).toEqual( [ `w` ] )
    } )

} )

describe( `triage_tasks`, () => {

    it( `each flag keeps only tasks lacking that field`, () => {
        const tasks = [ { id: 1, title: `a` }, { id: 2, scheduled: `2026-01-01` }, { id: 3, project_id: `w` } ]
        expect( triage_tasks( tasks, { date: true } ).map( ( { id } ) => id ) ).toEqual( [ 1, 3 ] )
        expect( triage_tasks( tasks, { date: true, project: true } ).map( ( { id } ) => id ) ).toEqual( [ 1 ] )
        expect( triage_tasks( tasks, {} ) ).toHaveLength( 3 )
    } )

} )

describe( `filter_tasks`, () => {

    const tasks = [
        { id: `a`, project_id: `w`, labels: [ `call` ], priority: 1, scheduled: `2026-12-03` },
        { id: `b`, project_id: `h`, labels: [], deadline: `2026-12-20` },
        { id: `c`, labels: [ `errand` ], priority: 2 },
    ]
    const ids = filter => filter_tasks( tasks, filter ).map( ( { id } ) => id )

    it( `passes everything without facets`, () => expect( ids( {} ) ).toEqual( [ `a`, `b`, `c` ] ) )

    it( `ORs within a facet, ANDs across facets`, () => {
        expect( ids( { labels: [ `call`, `errand` ] } ) ).toEqual( [ `a`, `c` ] )
        expect( ids( { labels: [ `call`, `errand` ], priorities: [ 2 ] } ) ).toEqual( [ `c` ] )
        expect( ids( { project_ids: new Set( [ `w`, `h` ] ) } ) ).toEqual( [ `a`, `b` ] )
    } )

    it( `p4 matches unprioritised tasks`, () => expect( ids( { priorities: [ 4 ] } ) ).toEqual( [ `b` ] ) )

    it( `date range keeps scheduled or deadline inside it, inclusive; undated drop out`, () => {
        expect( ids( { from: `2026-12-03`, to: `2026-12-03` } ) ).toEqual( [ `a` ] )
        expect( ids( { from: `2026-12-10` } ) ).toEqual( [ `b` ] )
        expect( ids( { to: `2026-12-31` } ) ).toEqual( [ `a`, `b` ] )
    } )

} )
