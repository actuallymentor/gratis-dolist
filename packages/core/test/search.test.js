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
        expect( find( `has:nonsense` ) ).toHaveLength( tasks.length ) // half-typed / unknown field: no constraint yet
    } )

    it( `has:parent = subtasks, !has:parent = top-level`, () => {
        const family = [ { id: `p`, title: `File taxes` }, { id: `k`, title: `Collect receipts`, parent_id: `p` } ]
        const run = query => family.filter( compile_search( query, { today, projects, labels } ).fn ).map( ( { id } ) => id )
        expect( run( `has:parent` ) ).toEqual( [ `k` ] )
        expect( run( `!has:parent` ) ).toEqual( [ `p` ] )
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

    it( `hostile and half-typed input never throws`, () => {
        const quoted = [ ...projects, { id: `x`, name: `My !x` } ]
        const run = query => compile_search( query, { today, projects: quoted, labels } )
        for( const query of [ `has:__proto__`, `!has:__proto__`, `has:constructor`, `!#"a !b"`, `!@"x !y"`, `#"abc !x`, `!`, `! !`, `!!`, `has:`, `!has:`, `#"Ops has:due"` ] ) {
            expect( () => tasks.filter( run( query ).fn ), query ).not.toThrow()
        }
        expect( tasks.filter( run( `has:__proto__` ).fn ) ).toHaveLength( tasks.length )
        expect( run( `!` ).empty ).toBe( true )
        expect( tasks.filter( run( `!#"My !x"` ).fn ) ).toHaveLength( tasks.length ) // nothing is in My !x
        expect( run( `#"My !x"` ).spans.some( ( { type } ) => type === `not` ) ).toBe( false )
    } )

    it( `overlong queries are cut at a word and the tail is flagged`, () => {
        const long = `${ `!a `.repeat( 2000 ) }tail`
        const started = performance.now()
        const { spans } = compile_search( long, { today } )
        expect( performance.now() - started ).toBeLessThan( 500 )
        const ignored = spans.find( ( { type } ) => type === `ignored` )
        expect( ignored.end ).toBe( long.length )
        expect( long[ ignored.start ] ).toBe( ` ` )
    } )

    it( `10k tasks filter well inside a frame budget`, () => {
        const many = Array.from( { length: 10_000 }, ( _, index ) => ( { id: `${ index }`, title: `Task ${ index } café`, notes: index % 3 ? `` : `some notes`, priority: index % 4 + 1, project_id: index % 2 ? `w` : null, scheduled: index % 5 ? null : `2026-11-25` } ) )
        const search = compile_search( `!#work !has:due p1 p2 cafe`, { today, projects, labels } )
        many.filter( search.fn ) // warm the fold cache, as a re-render would find it
        const started = performance.now()
        const hits = many.filter( search.fn )
        expect( performance.now() - started ).toBeLessThan( 50 )
        expect( hits.length ).toBeGreaterThan( 0 )
    } )

    it( `quotes: !"a phrase" negates it whole; "recurring" searches the word; !! cancels on filter terms`, () => {
        const more = [ ...tasks, { id: `r`, title: `Recurring invoices` }, { id: `t`, title: `Team lunch prep` } ]
        const hits = query => more.filter( compile_search( query, { today, projects, labels } ).fn ).map( ( { id } ) => id )
        expect( hits( `"recurring"` ) ).toEqual( [ `r` ] )
        expect( hits( `!"team lunch" @sensitive` ) ).toEqual( [ `c`, `d`, `f` ] )
        expect( hits( `!"team lunch"` ) ).not.toContain( `b` )
        expect( hits( `!"team lunch"` ) ).toContain( `a` )
        expect( hits( `!!has:deadline` ) ).toEqual( hits( `has:deadline` ) )
        expect( hits( `!!recurring` ) ).toEqual( [ `g` ] )
        expect( hits( `!""` ) ).toHaveLength( more.length )
        expect( hits( `"lunch team"` ) ).toEqual( [] ) // a phrase is one run, not scattered words
        expect( hits( `!at 9` ) ).not.toContain( `g` )
        expect( hits( `!9am` ) ).toEqual( hits( `!at 9` ) )
        expect( hits( `"has:due"` ) ).toEqual( [] ) // quoted = literal text, not the filter
    } )

    it( `and / && / or / || combine; groups nest; !( ) flips a group`, () => {
        expect( find( `p1 or p2` ) ).toEqual( [ `a`, `c` ] )
        expect( find( `p1 || p2` ) ).toEqual( find( `p1 or p2` ) )
        expect( find( `p1 OR p2` ) ).toEqual( find( `p1 or p2` ) )
        expect( find( `@sensitive and p3` ) ).toEqual( [ `d` ] )
        expect( find( `@sensitive && p3` ) ).toEqual( [ `d` ] )
        expect( find( `p1 and p2` ) ).toEqual( [] ) // explicit and: one task, one priority
        expect( find( `(has:due p2) or (has:deadline and #work)` ) ).toEqual( [ `a`, `b` ] )
        expect( find( `((p1 or p2) and @sensitive) or #home` ) ).toEqual( [ `c`, `e` ] )
        expect( find( `!(#work or @sensitive)` ) ).toEqual( [ `e`, `g`, `h`, `i` ] )
        expect( find( `!!(p1)` ) ).toEqual( [ `c` ] )
        expect( find( `(p1)||(p2)` ) ).toEqual( [ `a`, `c` ] )
        expect( find( `by tom or next week` ) ).toEqual( [ `b`, `d`, `e`, `h`, `i` ] ) // multi-word dates stay whole between operators
    } )

    it( `structural mistakes are flagged as errors, then read leniently`, () => {
        const errors_of = query => compile_search( query, { today, projects, labels } ).errors.map( ( { start, end } ) => query.slice( start, end ) )
        expect( errors_of( `(p1 or p2) and @call` ) ).toEqual( [] )
        expect( errors_of( `(p1) (p2)` ) ).toEqual( [ `(` ] )
        expect( errors_of( `(p1) #work` ) ).toEqual( [ `)` ] )
        expect( errors_of( `p1 or p2 and @call` ) ).toEqual( [ `and` ] )
        expect( errors_of( `p1 and p2 || @call` ) ).toEqual( [ `||` ] )
        expect( errors_of( `(p1 or p2` ) ).toEqual( [ `(` ] )
        expect( errors_of( `p1)` ) ).toEqual( [ `)` ] )
        expect( errors_of( `p1 or` ) ).toEqual( [ `or` ] )
        expect( errors_of( `and p1` ) ).toEqual( [ `and` ] )
        expect( errors_of( `()` ) ).toEqual( [ `()` ] )
        expect( find( `(p1) (@sensitive)` ) ).toEqual( [ `c` ] ) // missing operator = and
        expect( find( `p1 or p2 and @sensitive` ) ).toEqual( [ `c` ] ) // mixed = and first
        expect( find( `(p1 or p2` ) ).toEqual( [ `a`, `c` ] ) // unclosed = closed at the end
        expect( find( `p1 or` ) ).toEqual( [ `c` ] )
        expect( find( `()` ) ).toHaveLength( tasks.length )
        expect( errors_of( `p1||!(p2)` ) ).toEqual( [] ) // !( right after || is a negated group
        expect( find( `p1||!(p2)` ) ).toEqual( find( `p1 or !(p2)` ) )
        const stray = compile_search( `p1) p2`, { today, projects, labels } )
        expect( stray.errors.map( ( { start, end } ) => [ start, end ] ) ).toEqual( [ [ 2, 3 ] ] ) // one error, real offsets
    } )

    it( `operators are whole words outside quotes`, () => {
        const more = [ ...tasks, { id: `r`, title: `Rock and roll` }, { id: `s`, title: `Brandon` } ]
        const hits = query => more.filter( compile_search( query, { today, projects, labels } ).fn ).map( ( { id } ) => id )
        expect( hits( `"rock and roll"` ) ).toEqual( [ `r` ] )
        expect( hits( `brandon` ) ).toEqual( [ `s` ] ) // "and" inside a word is a word
        expect( hits( `#"Work" or #home` ) ).toEqual( [ `a`, `b`, `e` ] )
        const { spans } = compile_search( `p1 or (p2)`, { today, projects, labels } )
        expect( spans.filter( ( { type } ) => [ `op`, `paren` ].includes( type ) ).map( ( { type, start } ) => `${ type }${ start }` ) ).toEqual( [ `op3`, `paren6`, `paren9` ] )
    } )
} )
