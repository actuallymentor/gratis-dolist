import { afterEach, describe, expect, it } from 'vitest'
import { read_keymap } from '../src/modules/keymap.js'

const store = {}
globalThis.localStorage = { getItem: key => store[ key ] ?? null, setItem: ( key, value ) => store[ key ] = value }
afterEach( () => delete store[ `dolist:keymap` ] )

describe( `read_keymap`, () => {

    it( `a new default never steals a key the user already bound`, () => {
        store[ `dolist:keymap` ] = JSON.stringify( { next: `f`, previous: `k` } )
        const keymap = read_keymap()
        expect( keymap.next ).toBe( `f` )
        expect( keymap.filter ).toBe( null )
        expect( keymap.add ).toBe( `n` )
    } )

    it( `free keys get their defaults`, () => {
        expect( read_keymap().filter ).toBe( `f` )
    } )
} )
