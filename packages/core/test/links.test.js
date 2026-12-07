import { describe, expect, it } from 'vitest'
import { parse_quick_add, plain_title, title_parts } from '../src/index.js'

describe( `markdown links in titles`, () => {

    it( `splits plain and linked runs`, () => {
        expect( title_parts( `Read [the RFC](https://example.com/rfc) today-ish` ) ).toEqual( [
            { text: `Read ` },
            { text: `the RFC`, href: `https://example.com/rfc` },
            { text: ` today-ish` },
        ] )
    } )

    it( `handles several links, edges and mailto`, () => {
        expect( title_parts( `[a](http://a.io) and [b](mailto:b@c.io)` ) ).toEqual( [
            { text: `a`, href: `http://a.io` },
            { text: ` and ` },
            { text: `b`, href: `mailto:b@c.io` },
        ] )
    } )

    it( `shows the address when the label is empty`, () => {
        expect( title_parts( `[](https://x.io)` ) ).toEqual( [ { text: `https://x.io`, href: `https://x.io` } ] )
    } )

    it.each( [
        `Plain title`,
        `[click](javascript:alert(1))`,
        `[rel](/projects/1)`,
        `Brackets [only] here`,
        `Spaced [x]( https://x.io )`,
        `Bare [x](https://)`,
        `Broken [x](https://?)`,
        `Slashless [x](https:example.org/docs)`,
        `Empty [x](mailto:)`,
    ] )( `leaves %s as text`, title => {
        expect( title_parts( title ).every( part => !part.href ) ).toBe( true )
        expect( plain_title( title ) ).toBe( title )
    } )

    it( `keeps one level of parens in the target`, () => {
        expect( title_parts( `See [Foo](https://en.wikipedia.org/wiki/Foo_(bar)) now` ) ).toEqual( [
            { text: `See ` },
            { text: `Foo`, href: `https://en.wikipedia.org/wiki/Foo_(bar)` },
            { text: ` now` },
        ] )
    } )

    it( `tolerates null and stays fast on hostile input`, () => {
        expect( title_parts( null ) ).toEqual( [] )
        const started = performance.now()
        title_parts( `[`.repeat( 50_000 ) )
        title_parts( `[a](`.repeat( 20_000 ) )
        expect( performance.now() - started ).toBeLessThan( 500 )
    } )

    it( `plain_title keeps labels only`, () => {
        expect( plain_title( `Pay [invoice](https://bank.io/42) now` ) ).toBe( `Pay invoice now` )
    } )

    it( `quick-add never parses inside a label, even with nested parens in the target`, () => {
        const text = `[notes by fri draft](https://example.org/a_(b_(c)))`
        const { task } = parse_quick_add( text, { today: `2026-12-07` } )
        expect( task.title ).toBe( text )
        expect( task.deadline ?? null ).toBe( null )
    } )

    it( `survives quick-add parsing untouched`, () => {
        const { task } = parse_quick_add( `Read [notes by fri](https://x.io/at-5) tomorrow`, { today: `2026-12-07` } )
        expect( task.title ).toBe( `Read [notes by fri](https://x.io/at-5)` )
        expect( title_parts( task.title )[ 1 ] ).toEqual( { text: `notes by fri`, href: `https://x.io/at-5` } )
    } )

} )
