import { AppState, Platform } from 'react-native'
import { reloadAppAsync } from 'expo'
import Constants from 'expo-constants'
import { addNetworkStateListener } from 'expo-network'
import * as Passkeys from 'react-native-passkeys'
import { create_session } from '@dolist/app'
import { use_app_store } from '../stores/app'
import { read, write } from './device'
import { dolist, flush, set_clock_offset } from './dolist'
import { get_token, set_token } from './token'

// This app's half of account + sync (the rules: @dolist/app session): a token instead of a cookie,
// and the phone's own signals for network and foreground

export const ORIGIN = Constants.expoConfig?.extra?.origin ?? `https://dolist.gratis.sh`

// Reads give up fast; writes like sign-in get longer: a lost reply uses up the emailed code
const timeout_of = method => method === `GET` ? 15_000 : 30_000

/**
 * JSON call to our Worker. The token a sign-in returns is kept here and never handed on.
 * @param {string} path
 * @param {{ method?: string, body?: object }} [options]
 * @returns {Promise<object>} rejects with the server's message and `error.status`, or a plain "offline" error
 */
export const api = async ( path, { method = `GET`, body } = {} ) => {

    const token = get_token()
    const abort = new AbortController()
    const timer = setTimeout( () => abort.abort(), timeout_of( method ) )
    let response = null
    let json = null
    try {
        response = await fetch( `${ ORIGIN }${ path }`, {
            method,
            signal: abort.signal,
            credentials: `omit`,
            headers: { 'x-dolist-client': `native`, ...token && { authorization: `Bearer ${ token }` }, ...body && { 'content-type': `application/json` } },
            body: body && JSON.stringify( body ),
        } )

        // A success whose body didn't arrive whole is a failure: read as {} it would sign this phone out
        json = await response.json().catch( error => {
            if( response.ok ) throw error
            return {}
        } )
    } catch {
        throw new Error( `Couldn't reach Dolist. Check your connection.` )
    } finally {
        clearTimeout( timer )
    }

    if( !response.ok ) throw Object.assign( new Error( json.error || `Something went wrong (${ response.status })` ), { status: response.status } )

    // Definitely signed out: the token we sent is dead
    const over = path === `/api/logout` || path === `/api/session` && !json.signed_in
    if( over && token && token === get_token() ) await set_token( null )
    if( !json.token ) return json

    // Signed in: keep the token before anyone acts on it
    const { token: fresh, ...result } = json
    await set_token( fresh )
    return result
}

const device_label = () => `Dolist on ${ Platform.select( { ios: Platform.isPad ? `iPad` : `iPhone`, default: `Android` } ) }`

// Android only for now: on iOS a passkey needs the app's associated domain, so a signed build (.notes/HUMAN.md)
export const passkeys_supported = () => Platform.OS === `android` && Passkeys.isSupported()

// The user closing the system sheet isn't an error worth a message
const ceremony = start => async options => {
    try {
        return await start( options )
    } catch ( error ) {
        if( /cancel/i.test( `${ error?.code } ${ error?.name } ${ error?.message }` ) ) return null
        throw error
    }
}

const { set_account, set_sync_status, set_session_checked } = use_app_store.getState()
const session = create_session( {
    dolist,
    api,
    device_label,
    set_clock_offset,
    restart: () => reloadAppAsync(),
    storage: { get: read, set: write },
    ui: { get_account: () => use_app_store.getState().account, set_account, set_sync_status, set_session_checked },
    sync_url: `${ ORIGIN.replace( /^http/, `ws` ) }/sync`,
    create_socket: url => new WebSocket( url, undefined, { headers: { 'x-dolist-client': `native`, authorization: `Bearer ${ get_token() }` } } ),
    passkeys: { create: ceremony( Passkeys.create ), get: ceremony( Passkeys.get ) },
} )

export const {
    begin_sync, create_passkey, email_sign_in, local_owner, passkey_sign_in, refresh_account,
    send_email_link, sign_out, switch_device_account,
} = session

/**
 * Follows the phone: network changes drop or resume the socket, the background commits what's pending, and a
 * return after a while starts a fresh connection (the old one is usually dead without saying so).
 * @returns {Function} stop
 */
export const follow_device = () => {

    const RESUME_AFTER = 30_000
    let away_since = 0
    let online = true

    const app = AppState.addEventListener( `change`, state => {
        if( state === `background` ) {
            away_since = Date.now()
            flush().catch( () => {} ) // failures surface through the save-error toast
        }
        if( state !== `active` || !away_since ) return
        if( Date.now() - away_since >= RESUME_AFTER ) session.reconnect()
        else session.back_online()
        away_since = 0
    } )

    const network = addNetworkStateListener( ( { isConnected } ) => {
        const now_online = isConnected !== false
        if( now_online === online ) return
        online = now_online
        globalThis.navigator.onLine = online // like a browser's: sync then waits instead of retrying
        if( online ) session.back_online()
        else session.went_offline()
    } )

    return () => {
        app.remove()
        network.remove()
    }
}
