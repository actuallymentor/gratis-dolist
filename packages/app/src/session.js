import { REVOKED, get_pref, set_pref, start_sync } from '@dolist/store'

// One local database per account: switching opens the other one, so nothing on this device is ever deleted or merged
// across accounts. The first account keeps the original database
const MAIN = `dolist`
const DB_KEY = `dolist:db`
const owner_key = db => db === MAIN ? `dolist:owner` : `dolist:owner:${ db }`

/**
 * The local database this device has open. Read once at start, by the store and by the session.
 * @param {{ get: ( key: string ) => string|null }} storage
 * @returns {string}
 */
export const current_db = storage => storage.get( DB_KEY ) || MAIN

/**
 * Key prefix for unsent text, per database: a draft never turns up in another account.
 * @param {{ get: ( key: string ) => string|null }} storage
 * @returns {string}
 */
export const draft_prefix = storage => current_db( storage ) === MAIN ? `dolist:draft:` : `dolist:draft@${ current_db( storage ) }:`

const REQUEST_KEY = `dolist:email-request`
const LINK_TTL = 15 * 60_000

/**
 * Account + sync for one running app (plan §4.1): session check, sign-in (email code / link, passkey), the sync
 * connection, and which account this device's tasks belong to. Local-first: none of it is needed to use the app.
 * Everything a platform does its own way comes in here; the rules live once.
 * @param {object} platform
 * @param {{ store: object, flush: Function }} platform.dolist - from create_dolist_store
 * @param {( path: string, options?: { method?: string, body?: object } ) => Promise<object>} platform.api - JSON call to our
 *   Worker; rejects with `error.status` when the server answered non-2xx, without it when the reply was lost
 * @param {{ get: ( key: string ) => string|null, set: ( key: string, value: string ) => void }} platform.storage - per device, never throws
 * @param {{ get_account: Function, set_account: Function, set_sync_status: Function, set_session_checked: Function }} platform.ui
 * @param {( offset_ms: number ) => void} platform.set_clock_offset - server time minus device time
 * @param {() => void} platform.restart - reload the app, to open another database
 * @param {string} platform.sync_url - ws(s) endpoint
 * @param {( url: string ) => WebSocket} [platform.create_socket]
 * @param {() => string} platform.device_label - shown in the devices list
 * @param {{ create: Function, get: Function }} platform.passkeys - WebAuthn JSON in and out; null when the user cancelled
 * @param {() => void} [platform.announce] - tell this app's other windows that the account changed
 */
export const create_session = ( { dolist, api, storage, ui, set_clock_offset, restart, sync_url, create_socket, device_label, passkeys, announce = () => {} } ) => {

    const db = current_db( storage )

    /* ── Session ───────────────────────────────────────────────────────────── */

    /**
     * Reads the session and corrects the store clock to server time (half the round trip as latency).
     * @returns {Promise<Object|null>} account, or null when offline
     */
    const refresh_account = async () => {
        try {
            const sent = Date.now()
            const account = await api( `/api/session` )
            const received = Date.now()
            set_clock_offset( account.now + ( received - sent ) / 2 - received )
            ui.set_account( account )
            return account
        } catch {
            return null
        } finally {
            ui.set_session_checked( true )
        }
    }

    /**
     * The account this device's local tasks belong to. Set by the first sync (tasks made before any sign-in
     * join that account); kept after sign-out. Another account never syncs into them (see `begin_sync`).
     */
    const local_owner = () => storage.get( owner_key( db ) )

    /* ── Sync ──────────────────────────────────────────────────────────────── */

    // The running connection, and whose account it syncs
    let connection = null
    let connected_user = null

    // A close we can't explain: ask the server whether we're still signed in (offline = keep trying)
    const should_retry = async () => {
        const account = await refresh_account()
        return !account || account.signed_in && account.user_id === connected_user
    }

    const signed_out = () => {
        ui.set_sync_status( `signed_out` )
        ui.set_account( { ...ui.get_account(), signed_in: false, session_id: null } )
    }

    const end_sync = () => {
        connection?.stop()
        connection = null
        connected_user = null
    }

    // The server answers "what's due today?" for AI apps (worker tools.js), so it must know where today is.
    // The device used last decides; only after a sync, so an unchanged one is never written again
    const remember_timezone = () => {
        const { timeZone } = new Intl.DateTimeFormat().resolvedOptions()
        if( timeZone && get_pref( dolist.store, `timezone` ) !== timeZone ) set_pref( dolist.store, `timezone`, timeZone )
    }

    /**
     * Starts syncing if signed in. Safe to call repeatedly (after login, on boot).
     */
    const begin_sync = async () => {

        const account = await refresh_account()
        if( account && !account.signed_in ) return ui.set_sync_status( `off` )

        // Signed in as someone else now (another tab switched accounts): drop the old account's socket
        if( connection && account && account.user_id !== connected_user ) end_sync()
        if( connection ) return // also one that a call alongside this one just opened

        // This device holds another account's tasks: never merge them in. Settings offers the switch.
        // Offline (account unknown): keep trying as the device's own account; the server decides once reachable
        const owner = local_owner()
        if( account && owner && owner !== account.user_id ) return ui.set_sync_status( `other_account` )
        if( !account && !owner ) return
        if( !owner ) storage.set( owner_key( db ), account.user_id )

        // Not on disk = the next account could claim these tasks: no sync until it is
        if( !local_owner() ) return ui.set_sync_status( `offline` )
        connected_user = account?.user_id ?? owner

        connection = start_sync( dolist.store, {
            // Whose tasks these are: the server refuses when the session turns out to be someone else's
            url: `${ sync_url }?owner=${ encodeURIComponent( connected_user ) }`,
            create_socket,
            should_retry,
            on_status: ( status, { code } = {} ) => {
                if( status === `connecting` ) refresh_account()
                if( status === `synced` ) remember_timezone()
                if( status !== `stopped` ) return ui.set_sync_status( status )
                end_sync()
                if( code !== REVOKED && ui.get_account()?.signed_in ) return ui.set_sync_status( `other_account` )
                signed_out()
                refresh_account() // revoked elsewhere: the phone drops its dead token on the answer
            },
        } )
    }

    /**
     * Another window changed the account, or this one can't be sure: follow the server.
     */
    const follow_account = async () => {

        // Another tab switched to a different database: this one would keep adding to the old account's
        if( current_db( storage ) !== db ) return dolist.flush().then( restart, () => {} ) // a failed save stays open, and says so
        const account = await refresh_account()

        // Unknown (request failed) keeps whatever runs; only a definite sign-out stops sync
        if( !account || account.signed_in ) return begin_sync()
        end_sync()
        ui.set_sync_status( `off` )
    }

    /**
     * Opens the signed-in account's own database here. The other account's tasks, also ones that never synced,
     * wait in theirs until this device switches back.
     */
    const switch_device_account = async () => {
        const account = await refresh_account()
        if( !account?.signed_in ) return
        await dolist.flush()
        const next = storage.get( owner_key( MAIN ) ) === account.user_id ? MAIN : `${ MAIN }-${ account.user_id }`
        storage.set( owner_key( next ), account.user_id )
        storage.set( DB_KEY, next )

        // Not saved (full storage) = a restart would just open the old account again
        if( current_db( storage ) !== next ) throw new Error( `Couldn't switch: this device's storage is full` )
        announce()
        restart()
    }

    // Network events: drop the socket when it goes (offline edits stay local), reconnect without waiting out the backoff
    const went_offline = () => connection?.drop()
    const back_online = () => connection ? connection.retry_now() : begin_sync()

    // Back after a while asleep: the socket may be silently dead, so start fresh
    const reconnect = () => {
        if( !connection ) return begin_sync()
        connection.drop()
        connection?.retry_now()
    }

    /* ── Signing in and out ────────────────────────────────────────────────── */

    const signed_in = async result => {
        await begin_sync()
        announce()
        return result
    }

    /**
     * A sign-in call whose reply can be lost after the server already signed us in (the link or code is
     * used up by then): on failure, ask the server whether a new session exists and carry on with it.
     */
    const sign_in_call = async ( path, body ) => {
        const before = ui.get_account()?.session_id ?? null
        try {
            return await api( path, { method: `POST`, body: { ...body, label: device_label() } } )
        } catch ( error ) {

            // The server answered (wrong code, throttled, …): that's final. Only a lost reply is ambiguous
            if( error.status ) throw error
            const account = await refresh_account()
            if( account?.signed_in && account.session_id !== before ) return { session_id: account.session_id }
            throw error
        }
    }

    // An email link asked for on this device, so a link someone else sent can be told apart
    const requested_link_here = () => Date.now() - Number( storage.get( REQUEST_KEY ) ) < LINK_TTL

    /**
     * Mails a sign-in link + code. While signed in, it confirms an email for this account instead.
     * @param {string} email
     * @returns {Promise<{ sent_to: string }>}
     */
    const send_email_link = async email => {
        const result = await api( `/api/email-link`, { method: `POST`, body: { email } } )
        storage.set( REQUEST_KEY, String( Date.now() ) )
        return result
    }

    /**
     * Uses an email link: its token (from the URL), or the email + typed code.
     * @param {{ token?: string, email?: string, code?: string }} proof
     * @returns {Promise<{ session_id?: string, created?: boolean, added?: boolean }>}
     */
    const email_sign_in = async proof => {
        const result = await sign_in_call( `/api/login/email`, proof )
        return result.added ? result : signed_in( result )
    }

    /**
     * Signs in with any passkey saved for this site.
     * @returns {Promise<Object|null>} null when the user cancelled
     */
    const passkey_sign_in = async () => {
        const options = await api( `/api/passkey/login/options`, { method: `POST` } )
        const response = await passkeys.get( options )
        return response && signed_in( await sign_in_call( `/api/passkey/login`, { response } ) )
    }

    /**
     * Creates a passkey: signed out, a new account; signed in, another way into this one.
     * @param {boolean} for_new_account
     * @returns {Promise<Object|null>} null when the user cancelled
     */
    const create_passkey = async for_new_account => {
        const options = await api( `/api/passkey/register/options`, { method: `POST` } )
        const response = await passkeys.create( options )
        if( !response ) return null
        if( !for_new_account ) return api( `/api/passkey/register`, { method: `POST`, body: { response, label: device_label() } } )
        return signed_in( await sign_in_call( `/api/passkey/register`, { response } ) )
    }

    /**
     * Signs this device out. Its tasks stay; the account keeps syncing elsewhere.
     */
    const sign_out = async () => {
        await api( `/api/logout`, { method: `POST` } )
        end_sync()
        ui.set_account( { ...ui.get_account(), signed_in: false, session_id: null } ) // also when the check below fails
        announce()
        await refresh_account()
        ui.set_sync_status( `off` )
    }

    return {
        refresh_account, local_owner, begin_sync, end_sync, follow_account, switch_device_account,
        went_offline, back_online, reconnect,
        requested_link_here, send_email_link, email_sign_in, passkey_sign_in, create_passkey, sign_out,
    }
}
