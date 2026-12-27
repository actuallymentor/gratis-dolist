import { browserSupportsWebAuthn, startAuthentication, startRegistration, WebAuthnError } from '@simplewebauthn/browser'
import { create_session } from '@dolist/app'
import { dolist, set_clock_offset } from './dolist'
import { use_app_store } from '../stores/app'

/**
 * This browser's half of account + sync (the rules: @dolist/app session). Every tab holds its own WebSocket:
 * no leader election, so a frozen background tab can never stall the one in use. BroadcastChannel still mirrors tabs.
 */

/**
 * JSON call to our Worker. Throws with the server's message on non-2xx.
 * @param {string} path
 * @param {Object} [options] - { method, body }
 * @returns {Promise<Object>}
 */
export const api = async ( path, { method = `GET`, body } = {} ) => {

    // Reads give up fast (sync state must not hang); writes like sign-in get longer: aborting one on a slow
    // network can burn a single-use code
    const response = await fetch( path, {
        method,
        signal: AbortSignal.timeout( method === `GET` ? 10_000 : 30_000 ),
        headers: body ? { 'Content-Type': `application/json` } : undefined,
        body: body ? JSON.stringify( body ) : undefined,
    } )
    // A body that fails to arrive on a 2xx is a failure too (enrollment's recovery codes live there)
    const json = await response.json().catch( error => {
        if( response.ok ) throw error
        return {}
    } )
    if( !response.ok ) throw Object.assign( new Error( json.error || `Request failed (${ response.status })` ), { status: response.status } )
    return json
}

/**
 * Short human name for this browser, shown in the devices list.
 * @returns {string}
 */
export const device_label = () => {
    const ua = navigator.userAgent
    const browser = /Edg\//.test( ua ) ? `Edge` : /Firefox\//.test( ua ) ? `Firefox` : /Chrome\//.test( ua ) ? `Chrome` : /Safari\//.test( ua ) ? `Safari` : `Browser`
    const os = /iPhone|iPad/.test( ua ) ? `iOS` : /Android/.test( ua ) ? `Android` : /Mac OS/.test( ua ) ? `macOS` : /Windows/.test( ua ) ? `Windows` : /Linux/.test( ua ) ? `Linux` : ``
    return os ? `${ browser } on ${ os }` : browser
}

// Private mode: values last for this page only
const storage = {
    get: key => {
        try {
            return localStorage.getItem( key )
        } catch {
            return null
        }
    },
    set: ( key, value ) => {
        try {
            localStorage.setItem( key, value )
        } catch { /* nothing to do: the caller treats storage as best effort */ }
    },
}

// The user closing the browser's passkey sheet isn't an error worth a toast
const cancelled = error => error?.name === `NotAllowedError` || error instanceof WebAuthnError && error.code === `ERROR_CEREMONY_ABORTED`
const ceremony = start => async options => {
    try {
        return await start( { optionsJSON: options } )
    } catch ( error ) {
        if( cancelled( error ) ) return null
        throw error
    }
}
export const passkeys_supported = () => browserSupportsWebAuthn()

// Sign-in / sign-out in one tab: the others follow (they share the cookie, not the connection)
const account_channel = typeof BroadcastChannel === `undefined` ? null : new BroadcastChannel( `dolist:account` )

const { set_account, set_sync_status, set_session_checked } = use_app_store.getState()
const session = create_session( {
    dolist,
    api,
    storage,
    set_clock_offset,
    device_label,
    ui: { get_account: () => use_app_store.getState().account, set_account, set_sync_status, set_session_checked },
    sync_url: `${ location.protocol === `https:` ? `wss` : `ws` }://${ location.host }/sync`,
    passkeys: { create: ceremony( startRegistration ), get: ceremony( startAuthentication ) },
    announce: () => account_channel?.postMessage( `changed` ),
} )
account_channel?.addEventListener( `message`, session.follow_account )

export const {
    begin_sync, create_passkey, email_sign_in, local_owner, passkey_sign_in, refresh_account,
    requested_link_here, send_email_link, sign_out, switch_device_account,
} = session

// Back after a while hidden (laptop sleep, phone lock): the socket may be silently dead
const RESUME_AFTER = 60_000
let hidden_at = 0
document.addEventListener( `visibilitychange`, () => {
    if( document.hidden ) return hidden_at = Date.now()
    if( Date.now() - hidden_at >= RESUME_AFTER ) session.reconnect()
} )

window.addEventListener( `offline`, session.went_offline )
window.addEventListener( `online`, session.back_online )
