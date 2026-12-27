import * as Updates from 'expo-updates'
import { flush } from './dolist'
import { ORIGIN } from './session'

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

/**
 * Whether this install's native code is too old for any update: it needs a new install.
 * @returns {Promise<boolean>} false when we can't tell
 */
export const needs_reinstall = async () => {
    try {
        const { runtime } = await ( await fetch( `${ ORIGIN }/ota/current.json`, { cache: `no-store` } ) ).json()
        return Updates.isEnabled && Number( runtime ) > Number( Updates.runtimeVersion )
    } catch {
        return false
    }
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
