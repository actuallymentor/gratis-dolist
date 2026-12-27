import { AppState } from 'react-native'
import * as Updates from 'expo-updates'
import { use_app_store } from '../stores/app'
import { flush } from './dolist'

// Over-the-air updates. The native side already checks on every start and applies on the next one; this covers
// the app that stays open for days, and never restarts under someone who is typing

const CHECK_EVERY = 60 * 60_000
const AWAY_ENOUGH = 5 * 60_000

// Every deploy publishes, also ones that only change the web app: same content = nothing to fetch
const content_of = manifest => manifest?.metadata?.content
const is_new = ( { isAvailable, manifest } ) => isAvailable && content_of( manifest ) !== content_of( Updates.manifest )

/**
 * Fetches a newer version if there is one; it's then ready to apply.
 * @returns {Promise<boolean>} whether one is ready. Rejects when the server can't be reached
 */
export const fetch_update = async () => {
    if( !Updates.isEnabled ) return false
    if( use_app_store.getState().update_ready ) return true
    if( !is_new( await Updates.checkForUpdateAsync() ) ) return false
    await Updates.fetchUpdateAsync()
    use_app_store.getState().set_update_ready( true )
    return true
}

export const apply_update = async () => {
    await flush()
    await Updates.reloadAsync()
}

/**
 * Checks on return and hourly; applies when coming back after a while with nothing unsent.
 * @returns {Function} stop
 */
export const follow_updates = () => {

    if( !Updates.isEnabled ) return () => {}
    let away_since = 0
    let checked = Date.now() // the start already checked

    const app = AppState.addEventListener( `change`, async state => {
        if( state === `background` ) away_since = Date.now()
        if( state !== `active` ) return

        const { update_ready, unsaved } = use_app_store.getState()
        const was_away = away_since && Date.now() - away_since >= AWAY_ENOUGH
        away_since = 0
        if( update_ready && was_away && !unsaved.size ) return apply_update().catch( () => {} )
        if( Date.now() - checked < CHECK_EVERY ) return
        checked = Date.now()
        await fetch_update().catch( () => {} ) // offline: the next return tries again
    } )
    return () => app.remove()
}

// Shown in Settings: which code is running
export const build_name = () => Updates.updateId ? Updates.updateId.slice( 0, 8 ) : `built in`
