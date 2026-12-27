// Which screen a link into the app opens. Pure, so it's tested without a phone

// The app starts on Capture (its `/`), as the installed web app does; the site's own front page is Horizons
const CAPTURE = `/`
const MOVED = { '/inbox': `/triage`, '/today': `/horizons`, '/': `/horizons`, '/capture': CAPTURE }

/**
 * @param {string} link - a web link (https://dolist.gratis.sh/triage?task=…), dolist://…, or a bare path
 * @returns {string} the app's own path
 */
export const path_of = link => {

    // Opened from its icon, no link
    if( !link ) return CAPTURE

    let url = null
    try {
        url = new URL( link, `dolist://app/` )
    } catch {
        return CAPTURE
    }

    // Something was shared into the app: Capture picks it up
    if( url.hostname === `expo-sharing` ) return CAPTURE

    // A task link opens its task, whatever page it was copied from
    const task = url.searchParams.get( `task` )
    if( task ) return `/task/${ encodeURIComponent( task ) }`

    // dolist://triage puts the page in the host
    const path = url.protocol === `dolist:` && url.hostname !== `app` ? `/${ url.hostname }${ url.pathname.replace( /\/$/, `` ) }` : url.pathname
    return `${ MOVED[ path ] ?? path }${ url.search }`
}
