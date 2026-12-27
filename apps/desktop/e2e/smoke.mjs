// Opens the packaged app and adds a task, as a new user: node e2e/smoke.mjs (after `npm run dist`)
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron, expect } from '@playwright/test'

const dist = fileURLToPath( new URL( `../dist/`, import.meta.url ) )
const PACKAGED = {
    darwin: process.arch === `arm64` ? `mac-arm64/Dolist.app/Contents/MacOS/Dolist` : `mac/Dolist.app/Contents/MacOS/Dolist`,
    win32: `win-unpacked/Dolist.exe`,
    linux: `linux-unpacked/dolist`,
}

const app = await electron.launch( {
    executablePath: join( dist, PACKAGED[ process.platform ] ),
    args: [ `--user-data-dir=${ mkdtempSync( join( tmpdir(), `dolist-` ) ) }` ],
    chromiumSandbox: true,
} )

try {
    const window = await app.firstWindow()
    await window.getByText( `Continue without login` ).click( { timeout: 30_000 } )

    // The page gets no Node, and can't leave Dolist
    expect( await window.evaluate( () => typeof globalThis.require + typeof globalThis.process ) ).toBe( `undefinedundefined` )
    expect( await window.evaluate( () => typeof PublicKeyCredential ) ).toBe( process.platform === `win32` ? `function` : `undefined` )
    await app.evaluate( ( { shell } ) => {
        shell.openExternal = async url => {
            globalThis.opened = url
        }
    } )
    await window.evaluate( () => {
        location.href = `https://example.com/`
    } )
    await expect.poll( () => app.evaluate( () => globalThis.opened ) ).toBe( `https://example.com/` )

    await window.goto( new URL( `/capture`, window.url() ).href )
    await window.getByLabel( `New task` ).first().click()
    await window.keyboard.type( `Desktop smoke today` )
    await window.keyboard.press( `Enter` )
    await expect( window.getByText( `Desktop smoke`, { exact: true } ).first() ).toBeVisible()
    await window.goto( new URL( `/horizons`, window.url() ).href )
    await expect( window.getByText( `Desktop smoke`, { exact: true } ).first() ).toBeVisible()
    console.log( `Works on ${ process.platform }: ${ window.url() }` )
} finally {
    await ( await app.firstWindow() ).screenshot( { path: join( dist, `smoke.png` ) } ).catch( () => {} )
    await app.close()
}
