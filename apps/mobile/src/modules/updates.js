import { Linking, Platform } from 'react-native'
import { requireOptionalNativeModule } from 'expo'
import * as Updates from 'expo-updates'
import { use_app_store } from '../stores/app'
import { read, write } from './device'
import { flush } from './dolist'
import { find_new_app } from './new_app'
import { ORIGIN } from './session'
import { toast } from './toast'

// Over-the-air updates. The native side checks on every start and applies on the next one; this is Settings' "Update"

// Every deploy publishes, also ones that only change the web app: same content = nothing to fetch
const content_of = manifest => manifest?.metadata?.content
const is_new = ( { isAvailable, manifest } ) => isAvailable && content_of( manifest ) !== content_of( Updates.manifest )

/**
 * Fetches a newer version if there is one; it's then ready to apply.
 * @returns {Promise<boolean>} whether one is ready. Rejects when the server can't be reached
 */
export const fetch_update = async () => {
    if( !Updates.isEnabled ) return false
    if( !is_new( await Updates.checkForUpdateAsync() ) ) return false
    await Updates.fetchUpdateAsync()
    return true
}

// A connection that hangs must not keep Settings' button spinning
const fetch_soon = async ( url, options ) => {
    const abort = new AbortController()
    const timer = setTimeout( () => abort.abort(), 15_000 )
    try {
        return await fetch( url, { ...options, cache: `no-store`, signal: abort.signal } )
    } finally {
        clearTimeout( timer )
    }
}

// Whether this install's native code is too old for any update. False when we can't tell
const is_too_old = async () => {
    try {
        const { runtime } = await ( await fetch_soon( `${ ORIGIN }/ota/current.json` ) ).json()
        return Number( runtime ) > Number( Updates.runtimeVersion )
    } catch {
        return false
    }
}

// The config built into the installed app. Not Constants.expoConfig: after an over-the-air update that's the update's
const installed = () => {
    const config = requireOptionalNativeModule( `ExponentConstants` )?.manifest ?? {}
    return typeof config === `string` ? JSON.parse( config ) : config
}

/**
 * Looks for a newer app to install over this one (modules/new_app.js) and keeps the answer in the app store, for Settings.
 * @returns {Promise<object|null>} rejects when we can't tell
 */
export const check_new_app = async () => {
    if( !Updates.isEnabled ) return null
    const { android, extra } = installed()
    const new_app = await find_new_app( { platform: Platform.OS, store: extra?.store, build: android?.versionCode, too_old: await is_too_old() }, fetch_soon )
    use_app_store.getState().set_new_app( new_app )
    return new_app
}

export const get_new_app = ( { url } ) => Linking.openURL( url ).catch( () => toast.error( `Couldn't open ${ url }` ) )

const TOLD_KEY = `dolist:told-version`

/**
 * The start-up check: silent offline, and each version is announced once. One that can't update itself anymore is every time.
 * @returns {Promise<object|null>} the app to tell about
 */
export const new_app_to_announce = async () => {
    const new_app = await check_new_app().catch( () => null )
    if( !new_app || !new_app.too_old && read( TOLD_KEY ) === new_app.version ) return null
    if( new_app.version ) write( TOLD_KEY, new_app.version )
    return new_app
}

/**
 * Whether a newer version is downloaded and waits for a restart.
 * @returns {boolean}
 */
export const use_update_ready = () => {
    const { isUpdatePending, downloadedUpdate } = Updates.useUpdates()
    return isUpdatePending && content_of( downloadedUpdate?.manifest ) !== content_of( Updates.manifest )
}

export const apply_update = async () => {
    await flush()
    await Updates.reloadAsync()
}

// Shown in Settings: which code is running
export const build_name = () => Updates.updateId ? Updates.updateId.slice( 0, 8 ) : `built in`
