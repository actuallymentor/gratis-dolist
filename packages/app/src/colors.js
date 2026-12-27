// Project colors: stored as Todoist color names (imports keep theirs), drawn from one palette.
// PALETTE = the swatches offered in the project form; every Todoist name still resolves, so imports never lose a color.

const HEX = {
    berry_red: `#b8255f`,
    red: `#db4035`,
    orange: `#ff9933`,
    yellow: `#e0b000`,
    olive_green: `#afb83b`,
    lime_green: `#7ecc49`,
    green: `#299438`,
    mint_green: `#6accbc`,
    teal: `#158fad`,
    sky_blue: `#14aaf5`,
    light_blue: `#96c3eb`,
    blue: `#4073ff`,
    grape: `#884dff`,
    violet: `#af38eb`,
    lavender: `#eb96eb`,
    magenta: `#e05194`,
    salmon: `#ff8d85`,
    charcoal: `#808080`,
    grey: `#b8b8b8`,
    taupe: `#ccac93`,
}

// What the swatch row offers, in order (14, distinct in light and dark)
export const PALETTE = [ `berry_red`, `red`, `orange`, `yellow`, `olive_green`, `green`, `teal`, `sky_blue`, `blue`, `grape`, `violet`, `lavender`, `salmon`, `charcoal` ]

// Human names for the swatch buttons' labels
export const color_name = color => `${ color ?? `` }`.replaceAll( `_`, ` ` )

/**
 * The hex for a stored project color
 * @param {string} [color] - Todoist name (berry_red) or a #hex
 * @returns {string|undefined} undefined = no color (grey #)
 */
export const hex_of = color => {
    if( !color ) return undefined
    if( /^#[0-9a-f]{3,8}$/i.test( color ) ) return color
    return Object.hasOwn( HEX, color ) ? HEX[ color ] : undefined // synced/imported strings: never prototype keys
}
