// Connected apps and API keys, as Settings words them on every platform

export const API_HELP = `https://github.com/actuallymentor/gratis-dolist#connect-other-apps`

const day = ms => new Date( ms ).toLocaleDateString( undefined, { day: `numeric`, month: `short`, year: `numeric` } )

/**
 * The small print under a connected app or an API key.
 * `full` = reads and changes everything; without it, a connection from when they could only add.
 * @param {{ full: boolean, created: number, returns_to?: string, hint?: string, last_used?: number|null }} connection
 * @returns {string}
 */
export const connection_note = ( { full, created, returns_to, hint, last_used } ) => {
    if( !hint ) return `${ returns_to }, connected ${ day( created ) }${ full ? `` : `. Can only add tasks: connect it again for the rest` }`
    return `${ hint }…, ${ last_used ? `last used ${ day( last_used ) }` : `not used yet` }${ full ? `` : `. Can only add tasks` }`
}
