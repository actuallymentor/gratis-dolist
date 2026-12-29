import { afterEach, describe, expect, it, vi } from 'vitest'
import { create_session, current_db, draft_prefix } from '../src/session.js'

const { start_sync, prefs } = vi.hoisted( () => ( { start_sync: vi.fn(), prefs: new Map() } ) )
vi.mock( `@dolist/store`, () => ( { start_sync, REVOKED: 4401, get_pref: ( _, key ) => prefs.get( key ), set_pref: vi.fn( ( _, key, value ) => prefs.set( key, value ) ) } ) )
afterEach( () => start_sync.mockReset() )

// A device whose tasks belong to `owner`; `reply` = what /api/session says, null = unreachable
const device = ( { values = {}, reply = null } = {} ) => {
    const saved = new Map( Object.entries( values ) )
    const storage = { get: key => saved.get( key ) ?? null, set: ( key, value ) => saved.set( key, value ) }
    const state = { account: null, status: null, reply }
    const restart = vi.fn()
    const flush = vi.fn( async () => {} )
    start_sync.mockReturnValue( { stop: vi.fn(), drop: vi.fn(), retry_now: vi.fn() } )
    const session = create_session( {
        dolist: { store: {}, flush },
        storage,
        restart,
        api: async () => {
            if( !state.reply ) throw new Error( `offline` )
            return { now: Date.now(), ...state.reply }
        },
        set_clock_offset: () => {},
        sync_url: `wss://dolist/sync`,
        device_label: () => `test`,
        passkeys: {},
        ui: {
            get_account: () => state.account,
            set_account: account => state.account = account,
            set_sync_status: status => state.status = status,
            set_session_checked: () => {},
        },
    } )
    return { session, state, storage, restart, flush, connection: () => start_sync.mock.calls.at( -1 )[ 1 ] }
}
const signed_in = user_id => ( { signed_in: true, user_id, session_id: `s-${ user_id }` } )

describe( `whose tasks sync where`, () => {

    it( `names the owner of the local tasks, also when the session check failed`, async () => {
        const { session, connection } = device( { values: { 'dolist:owner': `ann` } } )
        await session.begin_sync()
        expect( connection().url ).toBe( `wss://dolist/sync?owner=ann` )
    } )

    it( `tells the server the time zone, once synced and only when it changed`, async () => {
        const { set_pref } = await import( `@dolist/store` )
        const { session, connection } = device( { values: { 'dolist:owner': `ann` } } )
        await session.begin_sync()
        connection().on_status( `connecting` )
        expect( set_pref ).not.toHaveBeenCalled()
        connection().on_status( `synced` )
        connection().on_status( `synced` )
        expect( set_pref ).toHaveBeenCalledTimes( 1 )
        expect( prefs.get( `timezone` ) ).toBe( new Intl.DateTimeFormat().resolvedOptions().timeZone )
    } )

    it( `stops retrying once the session turns out to be another account's`, async () => {
        const { session, state, connection } = device( { values: { 'dolist:owner': `ann` } } )
        await session.begin_sync()

        // Still unreachable: keep trying
        expect( await connection().should_retry( { code: 1006 } ) ).toBe( true )
        state.reply = signed_in( `bob` )
        expect( await connection().should_retry( { code: 1006 } ) ).toBe( false )
        connection().on_status( `stopped`, { code: 1006 } )
        expect( state.status ).toBe( `other_account` )
        expect( state.account.signed_in ).toBe( true )
    } )

    it( `says signed out when this session was revoked`, async () => {
        const { session, state, connection } = device( { values: { 'dolist:owner': `ann` }, reply: signed_in( `ann` ) } )
        await session.begin_sync()
        connection().on_status( `stopped`, { code: 4401 } )
        expect( state.status ).toBe( `signed_out` )
        expect( state.account.signed_in ).toBe( false )
    } )

    it( `never connects another account to these tasks`, async () => {
        const { session, state } = device( { values: { 'dolist:owner': `ann` }, reply: signed_in( `bob` ) } )
        await session.begin_sync()
        expect( state.status ).toBe( `other_account` )
        expect( start_sync ).not.toHaveBeenCalled()
    } )
} )

describe( `a rough start`, () => {

    it( `never syncs tasks whose owner couldn't be saved`, async () => {
        const { session, state, storage } = device( { reply: signed_in( `ann` ) } )
        storage.set = () => {}
        await session.begin_sync()
        expect( start_sync ).not.toHaveBeenCalled()
        expect( state.status ).toBe( `offline` )
    } )

    it( `starts syncing on return when the check after signing in had failed`, async () => {
        const { session, state } = device()
        await session.begin_sync()
        expect( start_sync ).not.toHaveBeenCalled()
        state.reply = signed_in( `ann` )
        await session.reconnect()
        expect( start_sync ).toHaveBeenCalledOnce()
    } )
} )

describe( `switching accounts`, () => {

    it( `takes the other open tabs along`, async () => {
        const { session, storage, restart, flush } = device( { values: { 'dolist:owner': `ann` }, reply: signed_in( `bob` ) } )
        storage.set( `dolist:db`, `dolist-bob` ) // what the tab that switched wrote
        await session.follow_account()
        expect( flush ).toHaveBeenCalled()
        expect( restart ).toHaveBeenCalledOnce()
        expect( start_sync ).not.toHaveBeenCalled()
    } )

    it( `keeps drafts with their own account`, () => {
        expect( draft_prefix( { get: () => null } ) ).toBe( `dolist:draft:` )
        expect( draft_prefix( { get: () => `dolist-bob` } ) ).toBe( `dolist:draft@dolist-bob:` )
    } )

    it( `opens the other account's own database, and the first one again on the way back`, async () => {
        const { session, storage, restart, flush } = device( { values: { 'dolist:owner': `ann` }, reply: signed_in( `bob` ) } )
        await session.switch_device_account()
        expect( flush ).toHaveBeenCalled()
        expect( restart ).toHaveBeenCalledOnce()
        expect( current_db( storage ) ).toBe( `dolist-bob` )

        // After the restart: Bob's tasks sync as Bob
        const values = Object.fromEntries( [ `dolist:owner`, `dolist:db`, `dolist:owner:dolist-bob` ].map( key => [ key, storage.get( key ) ] ) )
        const second = device( { values, reply: signed_in( `bob` ) } )
        await second.session.begin_sync()
        expect( second.connection().url ).toContain( `owner=bob` )

        second.state.reply = signed_in( `ann` )
        await second.session.switch_device_account()
        expect( current_db( second.storage ) ).toBe( `dolist` )
    } )
} )
