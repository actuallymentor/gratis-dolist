import { describe, expect, it } from 'vitest'
import { compile_search, family_index } from '@dolist/core'
import { label_tasks, project_tree, triage_tasks, visible_tree } from '../src/modules/selectors.js'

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

    it( `open tasks through a shorthand filter (the old toggles as has: terms)`, () => {
        const tasks = [ { id: 1, title: `a` }, { id: 2, title: `b`, scheduled: `2026-01-01` }, { id: 3, title: `c`, project_id: `w` }, { id: 4, title: `d`, completed_at: 1 } ]
        const ids = query => triage_tasks( family_index( tasks ), tasks, compile_search( query, { today: `2026-01-01` } ).fn ).map( ( { task } ) => task.id )
        expect( ids( `!has:due !has:deadline` ) ).toEqual( [ 1, 3 ] )
        expect( ids( `!has:due !has:project` ) ).toEqual( [ 1 ] )
        expect( ids( `` ) ).toHaveLength( 3 )
    } )

    it( `folds subtasks into their parent, and a dated subtask dates the family`, () => {
        const rows = [ { id: `p`, title: `P` }, { id: `c`, parent_id: `p`, scheduled: `2026-01-01` }, { id: `q`, title: `Q` }, { id: `d`, parent_id: `q` } ]
        const ids = query => triage_tasks( family_index( rows ), rows, compile_search( query, { today: `2026-01-01` } ).fn ).map( ( { task } ) => task.id )
        expect( ids( `` ) ).toEqual( [ `p`, `q` ] )
        expect( ids( `!has:due` ) ).toEqual( [ `q` ] )
    } )

} )

describe( `label_tasks`, () => {

    it( `lists labelled subtasks on their own, with a breadcrumb`, () => {
        const rows = [ { id: `p`, title: `P` }, { id: `c`, parent_id: `p`, labels: [ `x` ] } ]
        const [ entry ] = label_tasks( family_index( rows ), rows, `x` )
        expect( [ entry.task.id, entry.parent.id ] ).toEqual( [ `c`, `p` ] )
    } )

} )
