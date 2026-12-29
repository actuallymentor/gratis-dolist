// Is there a newer app to install? Over-the-air updates bring new screens; the native parts (the widget, shares) only
// come with a new install. Pure, so it's tested without a phone

const GITHUB = `https://github.com/actuallymentor/gratis-dolist/releases/latest`
const PLAY = `https://play.google.com/store/apps/details?id=sh.gratis.dolist`

// GitHub answers "latest" by redirecting to its tag: no API, so no rate limit on a phone network's shared address
const latest_release = async fetch_url => {
    const { ok, url } = await fetch_url( GITHUB, { method: `HEAD` } )
    const [ , version, build ] = `${ url }`.match( /\/tag\/apps-v(\d+\.\d+\.(\d+))$/ ) ?? []
    if( !ok || !version ) throw new Error( `No release found` )
    return { version, build: Number( build ) }
}

/**
 * The app to install over this one, if any.
 * @param {object} install - this install
 * @param {string} install.platform - only Android has something to download
 * @param {string} [install.store] - `play` for the Play Store's build: Google updates it, and forbids pointing anywhere else
 * @param {number} install.build - its version code
 * @param {boolean} install.too_old - its native code can't run our updates anymore
 * @param {Function} fetch_url - `fetch`
 * @returns {Promise<{ too_old: boolean, version?: string, url?: string, label?: string } | null>} rejects when GitHub can't be reached
 */
export const find_new_app = async ( { platform, store, build, too_old }, fetch_url ) => {

    if( platform !== `android` ) return too_old ? { too_old } : null
    if( store === `play` ) return too_old ? { too_old, url: PLAY, label: `Play Store` } : null

    // Too old, and its replacement isn't out yet or GitHub can't be reached: still say so, just without a download
    const latest = await latest_release( fetch_url ).catch( error => {
        if( !too_old ) throw error
    } )
    if( !( latest?.build > build ) ) return too_old ? { too_old } : null
    return { too_old, version: latest.version, url: `${ GITHUB }/download/Dolist-android.apk`, label: `Download` }
}
