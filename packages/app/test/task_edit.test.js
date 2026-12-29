import { describe, expect, it } from 'vitest'
import { read_title } from '../src/task_edit.js'

const ctx = { today: `2026-12-29`, projects: [], labels: [] }

// As the Worker stores a task from elsewhere: every word protected
const outside = title => ( { title, literal_mask: [ ...title.matchAll( /\S+/g ) ].map( ( { 0: word, index } ) => [ index, index + word.length ] ) } )

describe( `editing the title of a task added from elsewhere`, () => {

    it.each( [
        [ `Call Ana tomorrow`, `Call Anna tomorrow` ],
        [ `Buy a gift tomorrow at 5`, `Buy the gift tomorrow at 5` ], // `a` is also in `at`
        [ `Review with Anna tomorrow`, `Review tomorrow with Anna` ],
        [ `Pay #rent (tomorrow)`, `Pay the #rent (tomorrow)` ],
        [ `Bel Zoë morgen, by fri`, `Bel Zoë morgen of by fri` ],
    ] )( `%s → %s keeps its words`, ( title, text ) => {
        const { patch } = read_title( outside( title ), text, ctx )
        expect( patch ).toMatchObject( { title: text } )
        expect( patch ).not.toHaveProperty( `scheduled` )
        expect( patch ).not.toHaveProperty( `deadline` )
    } )

    it( `reads what the user adds`, () => {
        const { patch } = read_title( outside( `Call Anna` ), `Call Anna tomorrow`, ctx )
        expect( patch ).toMatchObject( { title: `Call Anna`, scheduled: `2026-12-30` } )
    } )
} )
