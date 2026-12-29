import { describe, expect, it, vi } from 'vitest'
import { find_new_app } from '../src/modules/new_app.js'

const github = ( tag = `apps-v1.0.20` ) => vi.fn( async () => ( { ok: true, url: `https://github.com/actuallymentor/gratis-dolist/releases/tag/${ tag }` } ) )
const install = { platform: `android`, build: 19, too_old: false }

describe( `find_new_app`, () => {

    it( `offers the APK on GitHub when a newer one is out`, async () => {
        const app = await find_new_app( install, github() )
        expect( app ).toMatchObject( { version: `1.0.20`, label: `Download` } )
        expect( app.url ).toBe( `https://github.com/actuallymentor/gratis-dolist/releases/latest/download/Dolist-android.apk` )
    } )

    it( `compares builds as numbers`, async () => {
        expect( await find_new_app( { ...install, build: 9 }, github( `apps-v1.0.10` ) ) ).toBeTruthy()
        expect( await find_new_app( { ...install, build: 100 }, github( `apps-v1.0.99` ) ) ).toBeNull()
    } )

    it( `is quiet on the newest one`, async () => {
        expect( await find_new_app( { ...install, build: 20 }, github() ) ).toBeNull()
    } )

    it( `never asks or links to GitHub in the Play Store's build`, async () => {
        const fetch_url = github()
        expect( await find_new_app( { ...install, store: `play` }, fetch_url ) ).toBeNull()
        const app = await find_new_app( { ...install, store: `play`, too_old: true }, fetch_url )
        expect( app.url ).toMatch( /^https:\/\/play\.google\.com\// )
        expect( fetch_url ).not.toHaveBeenCalled()
    } )

    it( `has nothing to download on iOS`, async () => {
        expect( await find_new_app( { ...install, platform: `ios` }, github() ) ).toBeNull()
        expect( await find_new_app( { ...install, platform: `ios`, too_old: true }, github() ) ).toEqual( { too_old: true } )
    } )

    it( `still says it's too old when there's nothing to download yet`, async () => {
        const too_old = { ...install, too_old: true }
        expect( await find_new_app( too_old, github() ) ).toMatchObject( { too_old: true, version: `1.0.20` } )
        expect( await find_new_app( too_old, github( `apps-v1.0.19` ) ) ).toEqual( { too_old: true } )
        expect( await find_new_app( too_old, async () => {
            throw new Error( `offline` ) 
        } ) ).toEqual( { too_old: true } )
    } )

    it( `rejects when the answer isn't a release`, async () => {
        await expect( find_new_app( install, github( `something-else` ) ) ).rejects.toThrow()
    } )
} )
