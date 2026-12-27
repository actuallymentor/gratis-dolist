// Over-the-air updates for the phone apps, expo-updates protocol v1 (https://docs.expo.dev/technical-specs/expo-updates-1/).
// CI exports the app's JS next to the web app (scripts/ota.mjs), so one deploy updates web, desktop and phones together:
//   /ota/<runtime version>/<platform>.json  { id, body, signature }: the current manifest for installs with that native code
//   /ota/assets/<hash>.<type>               its files, content-addressed

const RUNTIME = /^\d{1,9}$/
const PLATFORMS = [ `ios`, `android` ]

const PROTOCOL = { 'expo-protocol-version': `1`, 'expo-sfv-version': `0`, 'cache-control': `private, max-age=0` }
const no_update = () => new Response( null, { status: 204, headers: PROTOCOL } )

/**
 * Hono handler: the newest update this install can run, or 204 when there's none (or it already runs it).
 * A build whose native code we no longer export for simply stays on what it has.
 * @param {Object} c - Hono context
 */
export const app_update = async c => {

    const platform = c.req.header( `expo-platform` )
    const runtime = c.req.header( `expo-runtime-version` ) ?? ``
    if( !PLATFORMS.includes( platform ) || !RUNTIME.test( runtime ) ) return c.json( { error: `Not an app update request` }, 400 )

    // Missing files answer with index.html (single-page app), so only JSON counts
    const file = await c.env.ASSETS.fetch( new URL( `/ota/${ runtime }/${ platform }.json`, c.req.url ) )
    if( !file.ok || !file.headers.get( `content-type` )?.includes( `json` ) ) return no_update()

    const { id, body, signature } = await file.json()
    if( id === c.req.header( `expo-current-update-id` )?.toLowerCase() ) return no_update()
    return new Response( body, { headers: { ...PROTOCOL, 'content-type': `application/expo+json`, ...signature && { 'expo-signature': signature } } } )
}

/**
 * Hono handler: one file of an update. A file that's gone (a newer deploy replaced it) must be a real 404: the web
 * app's fallback page would be cached under its name for a year.
 * @param {Object} c - Hono context
 */
export const update_file = async c => {
    const file = await c.env.ASSETS.fetch( c.req.raw )
    return file.headers.get( `content-type` )?.includes( `html` ) ? c.notFound() : file
}
