// Dolist for Mac, Windows and Linux: the web app in its own window. It loads the live site, so every web deploy
// updates it; the site's service worker opens it offline. Nothing here is exposed to the page: no preload, no Node.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, Menu, nativeTheme, screen, session, shell } from 'electron'
import { place_of } from './links.js'

const ORIGIN = !app.isPackaged && process.env.DOLIST_ORIGIN || `https://dolist.gratis.sh`
const START = `${ ORIGIN }/horizons`
const OFFLINE = fileURLToPath( new URL( `offline.html`, import.meta.url ) )
const is_mac = process.platform === `darwin`

let window = null

/* ── Window size + place, kept between starts ─────────────────────────────── */

const bounds_file = () => join( app.getPath( `userData` ), `window.json` )

const saved_bounds = () => {
    try {
        const { x, y, width, height, maximized } = JSON.parse( readFileSync( bounds_file(), `utf8` ) )

        // Only where a screen still is: the external monitor may be gone
        const { workArea } = screen.getDisplayMatching( { x, y, width, height } )
        const visible = x < workArea.x + workArea.width - 80 && x + width > workArea.x + 80 && y >= workArea.y - 10 && y < workArea.y + workArea.height - 80
        return { width, height, maximized, ...visible && { x, y } }
    } catch {
        return { width: 1240, height: 820 }
    }
}

const save_bounds = () => {
    try {
        writeFileSync( bounds_file(), JSON.stringify( { ...window.getNormalBounds(), maximized: window.isMaximized() } ) )
    } catch {
        // A full disk costs the window its place, nothing more
    }
}

/* ── Window ───────────────────────────────────────────────────────────────── */

const open_outside = url => place_of( url, ORIGIN ) === `browser` && shell.openExternal( url )

const open_window = () => {

    const { maximized, ...bounds } = saved_bounds()
    window = new BrowserWindow( {
        ...bounds,
        minWidth: 380,
        minHeight: 480,
        title: `Dolist`,
        backgroundColor: nativeTheme.shouldUseDarkColors ? `#002b36` : `#fafbfc`,
        autoHideMenuBar: true,
        webPreferences: {
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            spellcheck: true,

            // Only Windows brings its own passkey sheet; elsewhere the page shouldn't offer them: email code instead
            ...process.platform !== `win32` && { disableBlinkFeatures: `WebAuth` },
        },
    } )
    if( maximized ) window.maximize()

    // Links to anywhere else open in the browser; the window only ever shows Dolist
    const { webContents } = window
    webContents.setWindowOpenHandler( ( { url } ) => {
        if( place_of( url, ORIGIN ) === `here` ) window.loadURL( url )
        else open_outside( url )
        return { action: `deny` }
    } )
    const keep_here = event => {
        if( place_of( event.url, ORIGIN ) === `here` ) return
        event.preventDefault()
        open_outside( event.url )
    }
    webContents.on( `will-navigate`, keep_here )
    webContents.on( `will-redirect`, keep_here )

    // First start without a connection: nothing is stored yet, so say so, and try again by itself
    let retry = null
    webContents.on( `did-fail-load`, ( _, code, reason, url, is_main_frame ) => {
        const ABORTED = -3 // superseded by another navigation
        if( !is_main_frame || code === ABORTED || !url.startsWith( ORIGIN ) ) return
        window.loadFile( OFFLINE )
        clearTimeout( retry )
        retry = setTimeout( () => window && window.loadURL( START ), 5_000 )
    } )

    window.on( `close`, save_bounds )
    window.on( `closed`, () => {
        clearTimeout( retry )
        window = null
    } )
    window.loadURL( START )
}

const show_window = () => {
    if( !window ) return open_window()
    if( window.isMinimized() ) window.restore()
    window.show()
    window.focus()
}

/* ── Menu: the usual one, so copy, paste, zoom and quit work as everywhere ── */

const menu = () => Menu.buildFromTemplate( [
    ...is_mac ? [ { role: `appMenu` } ] : [],
    { role: `fileMenu` },
    { role: `editMenu` },
    { label: `View`, submenu: [
        { label: `Reload`, accelerator: `CmdOrCtrl+R`, click: () => window?.loadURL( place_of( window.webContents.getURL(), ORIGIN ) === `here` ? window.webContents.getURL() : START ) },
        { type: `separator` },
        { role: `resetZoom` }, { role: `zoomIn` }, { role: `zoomOut` },
        { type: `separator` },
        { role: `togglefullscreen` },
    ] },
    { role: `windowMenu` },
    { role: `help`, submenu: [ { label: `About Dolist`, click: () => dialog.showMessageBox( { message: `Dolist`, detail: `App ${ app.getVersion() }\nThe rest updates by itself with ${ new URL( ORIGIN ).host }.` } ) } ] },
] )

/* ── App ──────────────────────────────────────────────────────────────────── */

// A second start brings the first window forward: two would fight over the same local data
if( !app.requestSingleInstanceLock() ) app.quit()
else {
    app.setAppUserModelId( `sh.gratis.dolist` )
    app.on( `second-instance`, show_window )
    app.on( `activate`, show_window )
    app.on( `window-all-closed`, () => is_mac || app.quit() )
    app.whenReady().then( () => {

        // The app needs none of the powers a page can ask for, except copying to the clipboard and keeping its storage
        const ALLOWED = [ `clipboard-sanitized-write`, `persistent-storage`, `fullscreen` ]
        session.defaultSession.setPermissionRequestHandler( ( _, permission, answer ) => answer( ALLOWED.includes( permission ) ) )

        Menu.setApplicationMenu( menu() )
        open_window()
    } )
}
