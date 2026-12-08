import { describe, expect, it } from 'vitest'
import { read_when, when_text } from '../src/modules/when.js'

const today = `2026-12-08`
const now = `18:00`

describe( `read_when`, () => {

    it( `reads dates and times the quick-add way`, () => {
        expect( read_when( `tom at 5`, { today, now } ) ).toEqual( { date: `2026-12-09`, time: `17:00` } )
        expect( read_when( `fri`, { today, now } ) ).toEqual( { date: `2026-12-11` } )
    } )

    it( `reads deadlines as "by …"`, () => {
        expect( read_when( `fri at 4`, { deadline: true, today, now } ) ).toEqual( { date: `2026-12-11`, time: `16:00` } )
        expect( read_when( `15 jan 2030`, { deadline: true, today, now } ) ).toEqual( { date: `2030-01-15` } )
    } )

    it( `a bare time keeps the field's own date, even when past`, () => {
        expect( read_when( `5pm`, { today, now, date: `2026-12-20` } ) ).toEqual( { date: `2026-12-20`, time: `17:00` } )
        expect( read_when( `at 4`, { deadline: true, today, now, date: `2026-12-20` } ) ).toEqual( { date: `2026-12-20`, time: `16:00` } )
        expect( read_when( `9:30`, { today, now } ) ).toEqual( { date: today, time: `09:30` } )
        expect( read_when( `5pm`, { today, now } ) ).toEqual( { date: today, time: `17:00` } )
    } )

    it( `refuses half-understood text`, () => {
        expect( read_when( `fri maybe`, { today, now } ) ).toBeNull()
        expect( read_when( `every mon`, { today, now } ) ).toBeNull()
        expect( read_when( `tom !1`, { today, now } ) ).toBeNull()
        expect( read_when( `fri #home`, { deadline: true, today, now } ) ).toBeNull()
        expect( read_when( `fri mon`, { today, now } ) ).toBeNull()
        expect( read_when( `5pm by fri`, { today, now } ) ).toBeNull()
        expect( read_when( `fri 5pm 6pm`, { today, now } ) ).toBeNull()
        expect( read_when( `fri 5pm 6pm`, { deadline: true, today, now } ) ).toBeNull()
        expect( read_when( `   `, { today, now } ) ).toBeNull()
    } )
} )

describe( `when_text`, () => {
    it( `shows the relative date and time`, () => {
        expect( when_text( `2026-12-09`, `17:00`, today ) ).toBe( `Tomorrow · 17:00` )
        expect( when_text( null, null, today ) ).toBe( `` )
        expect( when_text( null, `17:00`, today ) ).toBe( `17:00` )
    } )
} )
