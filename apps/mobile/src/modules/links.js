// Which screen a link into the app opens. Pure, so it's tested without a phone

// The app starts on Capture (its `/`), as the installed web app does
const CAPTURE = `/`
const MOVED = { '/inbox': `/triage`, '/today': `/horizons`, '/capture': CAPTURE }

/**
 * @param {string} link - a web link (https://dolist.gratis.sh/triage?task=…), dolist://…, or a bare path
 * @returns {string} the app's own path
 */
export const path_of = link => {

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

    // The site's front page is Horizons. Opening the app from its icon arrives as dolist:///, and stays on Capture
    if( url.protocol.startsWith( `http` ) && url.pathname === `/` ) return `/horizons${ url.search }`

    // dolist://triage puts the page in the host
    const path = url.protocol === `dolist:` && url.hostname && url.hostname !== `app` ? `/${ url.hostname }${ url.pathname.replace( /\/$/, `` ) }` : url.pathname
    return `${ MOVED[ path ] ?? path }${ url.search }`
}
