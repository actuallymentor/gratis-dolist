import { Appearance, StyleSheet, useColorScheme } from 'react-native'
import { read, write } from './device'

// The web app's design tokens (apps/web/src/index.css)
const BASE = { accent: `#7ec0d0`, radius: 10, radius_sm: 7 }
const LIGHT = {
    ...BASE, page: `#fafbfc`, surface: `#ffffff`, sunk: `#f2f5f7`, line: `#e5e9ed`, line_soft: `#eef1f4`,
    fg: `#1a1a2e`, muted: `#6b7280`, faint: `#9aa3ad`, accent_strong: `#376675`, accent_tint: `#7ec0d024`,
    p1: `#d0603e`, p2: `#b8860b`, p3: `#376675`, p4: `#9aa3ad`, ok: `#2f8a5b`, bad: `#c2453a`,
}
const DARK = {
    ...BASE, dark: true, page: `#002b36`, surface: `#073642`, sunk: `#04313c`, line: `#134652`, line_soft: `#0d3f4b`,
    fg: `#e6ecf0`, muted: `#aab6c1`, faint: `#6f8792`, accent_strong: `#7ec0d0`, accent_tint: `#7ec0d01f`,
    p1: `#e98a6a`, p2: `#f0c040`, p3: `#7ec0d0`, p4: `#6f8792`, ok: `#5cc28a`, bad: `#ef7d70`,
}

// `system` (default) | `light` | `dark`, remembered on this device. Set app-wide, so system pickers and keyboards follow too
const KEY = `dolist:theme`
export const read_theme = () => read( KEY ) || `system`
export const apply_theme = theme => {
    write( KEY, theme )
    Appearance.setColorScheme?.( theme === `system` ? `unspecified` : theme )
}
if( read_theme() !== `system` ) apply_theme( read_theme() )

export const use_theme = () => useColorScheme() === `dark` ? DARK : LIGHT

/**
 * A stylesheet that follows the theme.
 * @param {( c: typeof LIGHT ) => object} make - styles from the theme's colors
 * @returns {() => object} hook returning the styles
 */
export const themed = make => {
    const sheets = new Map()
    return () => {
        const c = use_theme()
        if( !sheets.has( c ) ) sheets.set( c, StyleSheet.create( make( c ) ) )
        return sheets.get( c )
    }
}

// A color at some opacity: soft( `#376675`, .16 )
export const soft = ( hex, opacity ) => `${ hex }${ Math.round( opacity * 255 ).toString( 16 ).padStart( 2, `0` ) }`
