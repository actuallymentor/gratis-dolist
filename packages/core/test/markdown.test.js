import { describe, expect, it } from 'vitest'
import { inline_markdown, plain_text } from '../src/markdown.js'

describe( `inline_markdown`, () => {

    it( `turns a markdown link into a link token`, () => {
        expect( inline_markdown( `Write monthly Mentor newsletter [login](https://mentor.email)` ) ).toEqual( [
            { type: `text`, text: `Write monthly Mentor newsletter ` },
            { type: `link`, text: `login`, href: `https://mentor.email` },
        ] )
    } )

    it( `keeps plain titles as one text token`, () => {
        expect( inline_markdown( `Buy milk at 5 * 2` ) ).toEqual( [ { type: `text`, text: `Buy milk at 5 * 2` } ] )
    } )

    it( `links bare URLs without trailing punctuation`, () => {
        expect( inline_markdown( `See https://x.com/a, then www.y.org.` ) ).toEqual( [
            { type: `text`, text: `See ` },
            { type: `link`, text: `https://x.com/a`, href: `https://x.com/a` },
            { type: `text`, text: `, then ` },
            { type: `link`, text: `www.y.org`, href: `https://www.y.org` },
            { type: `text`, text: `.` },
        ] )
    } )

    it( `keeps balanced parens in bare URLs`, () => {
        expect( inline_markdown( `(https://en.wikipedia.org/wiki/Foo_(bar))` )[ 1 ].href ).toBe( `https://en.wikipedia.org/wiki/Foo_(bar)` )
    } )

    it( `never links unsafe schemes`, () => {
        expect( inline_markdown( `[x](javascript:alert(1))` ) ).toEqual( [ { type: `text`, text: `[x](javascript:alert(1))` } ] )
    } )

    it( `handles emphasis and code`, () => {
        expect( inline_markdown( `**Big** *small* _also_ \`npm i\` snake_case_name` ).map( ( { type } ) => type ) )
            .toEqual( [ `bold`, `text`, `italic`, `text`, `italic`, `text`, `code`, `text` ] )
    } )

    it( `plain_text drops markup`, () => {
        expect( plain_text( `Read [the docs](https://a.b) **now**` ) ).toBe( `Read the docs now` )
    } )
} )
