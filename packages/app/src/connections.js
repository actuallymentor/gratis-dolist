// Connected apps and API keys, as Settings words them on every platform

export const API_HELP = `https://github.com/actuallymentor/gratis-dolist#add-tasks-from-elsewhere`

const day = ms => new Date( ms ).toLocaleDateString( undefined, { day: `numeric`, month: `short`, year: `numeric` } )

/**
 * The small print under a connected app or an API key.
 * @param {{ created: number, returns_to?: string, hint?: string, last_used?: number|null }} connection
 * @returns {string}
 */
export const connection_note = ( { created, returns_to, hint, last_used } ) => {
    if( !hint ) return `${ returns_to }, connected ${ day( created ) }`
    return `${ hint }…, ${ last_used ? `last used ${ day( last_used ) }` : `not used yet` }`
}
