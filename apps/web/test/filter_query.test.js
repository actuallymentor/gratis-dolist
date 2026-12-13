import { describe, expect, it } from 'vitest'
import { cycle_mode, mode_of, replace_term, set_mode, suggestions, term_at } from '../src/modules/filter_query.js'

const projects = [ { path: `Work`, name: `Work` }, { path: `Work/Clients`, name: `Clients` }, { path: `Side gig`, name: `Side gig` } ]
const labels = [ `call`, `errands` ]
const inserts = ( partial, ctx = { projects, labels } ) => suggestions( partial, ctx ).map( ( { insert } ) => insert )

describe( `term_at / replace_term`, () => {

    it( `finds the term around the caret and swaps it, one space after`, () => {
        const text = `p1 #wo !has:d`
        expect( term_at( text, 6 ) ).toEqual( { start: 3, end: 6, text: `#wo` } )
        expect( term_at( `(p1 or !(#ho)`, 12 ) ).toEqual( { start: 9, end: 12, text: `#ho` } )
        expect( replace_term( `(#ho)`, term_at( `(#ho)`, 4 ), `#Home` ) ).toEqual( { text: `(#Home)`, caret: 6 } )
        expect( term_at( `#wo||p2`, 3 ) ).toEqual( { start: 0, end: 3, text: `#wo` } )
        expect( replace_term( `#wo||p2`, term_at( `#wo||p2`, 3 ), `#Work` ).text ).toBe( `#Work ||p2` )
        expect( term_at( `p1&&#ho`, 7 ) ).toEqual( { start: 4, end: 7, text: `#ho` } )
        expect( term_at( text, text.length ).text ).toBe( `!has:d` )
        expect( term_at( `p1 `, 3 ).text ).toBe( `` )
        expect( replace_term( text, term_at( text, 6 ), `#Work` ) ).toEqual( { text: `p1 #Work !has:d`, caret: 9 } )
    } )
} )

describe( `modes`, () => {

    it( `reads, sets and cycles a term without touching the rest`, () => {
        expect( mode_of( `#home !has:deadline`, `has:deadline` ) ).toBe( `lacks` )
        expect( mode_of( `#home`, `has:deadline` ) ).toBe( `any` )
        expect( set_mode( `#home !has:deadline`, `has:deadline`, `has` ) ).toBe( `#home has:deadline` )
        expect( set_mode( `#home !has:deadline`, `has:deadline`, `any` ) ).toBe( `#home` )
        expect( cycle_mode( ``, `p1` ) ).toBe( `p1` )
        expect( cycle_mode( `p1`, `p1` ) ).toBe( `!p1` )
        expect( cycle_mode( `!p1`, `p1` ) ).toBe( `` )
    } )

    it( `knows aliases and never edits inside quoted names`, () => {
        expect( mode_of( `has:date`, `has:due` ) ).toBe( `has` )
        expect( mode_of( `!has:labels`, `has:label` ) ).toBe( `lacks` )
        expect( mode_of( `!1`, `p1` ) ).toBe( `has` )
        expect( mode_of( `!!1`, `p1` ) ).toBe( `lacks` )
        expect( set_mode( `has:date #x`, `has:due`, `lacks` ) ).toBe( `#x !has:due` )
        expect( set_mode( `#"Ops has:due Queue"`, `has:due`, `lacks` ) ).toBe( `#"Ops has:due Queue" !has:due` )
        expect( set_mode( `#"Work  recurring" recurring`, `recurring`, `any` ) ).toBe( `#"Work  recurring"` )
    } )
} )

describe( `suggestions`, () => {

    it( `completes projects (by path or own name), labels, has: and priorities`, () => {
        expect( inserts( `#wo` ) ).toEqual( [ `#Work`, `#Work/Clients` ] )
        expect( inserts( `#cli` ) ).toEqual( [ `#Work/Clients` ] )
        expect( inserts( `#si` ) ).toEqual( [ `#"Side gig"` ] )
        expect( inserts( `@e` ) ).toEqual( [ `@errands` ] )
        expect( inserts( `has:d` ) ).toEqual( [ `has:due`, `has:deadline` ] )
        expect( inserts( `p` ) ).toEqual( [ `p1`, `p2`, `p3`, `p4` ] )
        expect( inserts( `#work` ) ).toEqual( [ `#Work`, `#Work/Clients` ] ) // the finished name stays first
        expect( inserts( `#clients` ) ).toEqual( [] ) // its own name is finished too
    } )

    it( `! negates the suggestion and its hint; a bare ! offers the has: terms`, () => {
        expect( suggestions( `!has:dea`, { projects, labels } ) ).toEqual( [ { insert: `!has:deadline`, hint: `No deadline` } ] )
        expect( inserts( `#op`, { projects: [ { path: `Ops(Q1)`, name: `Ops(Q1)` } ], labels: [ `R&&D` ] } ) ).toEqual( [ `#"Ops(Q1)"` ] ) // ( ) would split the name
        expect( inserts( `@r`, { projects: [], labels: [ `R&&D` ] } ) ).toEqual( [ `@"R&&D"` ] )
        expect( inserts( `!#w` ) ).toEqual( [ `!#Work`, `!#Work/Clients` ] )
        expect( inserts( `!` ) ).toHaveLength( 8 ) // every has: term (incl. has:parent) fits
        expect( inserts( `!1` ) ).toEqual( [] )
    } )

    it( `nothing for empty, plain words or a finished term`, () => {
        expect( inserts( `` ) ).toEqual( [] )
        expect( inserts( `invoice` ) ).toEqual( [] )
        expect( inserts( `#Work/Clients` ) ).toEqual( [] )
        expect( inserts( `recurring` ) ).toEqual( [] )
    } )
} )
