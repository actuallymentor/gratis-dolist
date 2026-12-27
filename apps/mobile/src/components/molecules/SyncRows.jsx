import { useEffect, useRef, useState } from 'react'
import { Alert, View } from 'react-native'
import { useIsFocused, useRouter } from 'expo-router'
import { Download, Fingerprint, LogIn, LogOut, Mail, Save, Trash2 } from 'lucide-react-native'
import { SYNC_STATUS } from '@dolist/app'
import Button from '../atoms/Button'
import Input from '../atoms/Input'
import Row, { Rows } from '../atoms/Row'
import SaveFile from './SaveFile'
import { api, create_passkey, email_sign_in, passkeys_supported, refresh_account, send_email_link, sign_out, switch_device_account } from '../../modules/session'
import { toast } from '../../modules/toast'
import { get_token } from '../../modules/token'
import { use_app_store } from '../../stores/app'

const when = value => new Date( value ).toLocaleString( undefined, { day: `numeric`, month: `short`, year: `numeric`, hour: `2-digit`, minute: `2-digit` } )

/**
 * Settings → Sync: account (email, passkeys), devices with sign out, nightly backups (save one as a file, then
 * Import file = restore). Signing in lives on /signin.
 */
export default function SyncRows() {

    const router = useRouter()
    const account = use_app_store( state => state.account )
    const status = use_app_store( state => state.sync_status )
    const [ devices, set_devices ] = useState( [] )
    const [ passkeys, set_passkeys ] = useState( [] )
    const [ backups, set_backups ] = useState( [] )

    // Adding an email: address, then the code from the mail
    const [ new_email, set_new_email ] = useState( `` )
    const [ email_sent_to, set_email_sent_to ] = useState( null )
    const [ email_code, set_email_code ] = useState( `` )

    const signed_in = !!account?.signed_in
    const synced = status === `synced`

    // Lists load independently (a backup outage must never hide Sign out), and again once sync recovers;
    // a failed load keeps what was shown
    const load_lists = () => {
        api( `/api/devices` ).then( set_devices, () => {} )
        api( `/api/passkeys` ).then( set_passkeys, () => {} )
        api( `/api/snapshots` ).then( set_backups, () => {} )
    }
    useEffect( () => {
        if( signed_in ) load_lists()
    }, [ signed_in, synced ] )
    useEffect( () => {
        refresh_account()
    }, [] )

    // Every action: errors become a toast
    const attempt = action => async ( ...args ) => {
        try {
            await action( ...args )
        } catch ( error ) {
            toast.error( error.message )
        }
    }

    // Another account's tasks are here: they stay in their own database, this account gets its own
    const switch_account = () => Alert.alert( `Use this account here?`, `The other account's tasks stay on this device, out of sight, and come back when you switch back.`, [
        { text: `Cancel`, style: `cancel` },
        { text: `Switch`, onPress: attempt( switch_device_account ) },
    ] )

    const add_passkey = attempt( async () => {
        if( !await create_passkey( false ) ) return
        toast( `Passkey added` )
        load_lists()
    } )
    const remove_passkey = attempt( async key => {
        await api( `/api/passkeys/${ encodeURIComponent( key.id ) }`, { method: `DELETE` } )
        toast( `Passkey removed. Also delete it from your password manager.` )
        load_lists()
    } )

    const send_email = attempt( async () => {
        const { sent_to } = await send_email_link( new_email.trim() )
        set_email_sent_to( sent_to )
    } )
    const confirm_email = attempt( async () => {
        await email_sign_in( { email: email_sent_to, code: email_code.trim() } )
        set_email_sent_to( null )
        set_email_code( `` )
        set_new_email( `` )
        await refresh_account()
        toast( `Email added` )
    } )

    const revoke = attempt( async device => {
        if( device.id === account?.session_id ) {
            await sign_out()
            return toast( `Signed out. Your tasks stay on this device.` )
        }
        await api( `/api/devices/${ device.id }`, { method: `DELETE` } )
        toast( `Signed out “${ device.label }”` )
        load_lists()
    } )

    // Only while synced: then this device's changes are on the server, so the backup includes them
    const back_up = attempt( async () => {
        if( !synced ) return toast( `Wait until this device is synced, so the backup includes your latest changes` )
        await api( `/api/snapshots`, { method: `POST` } )
        toast( `Backed up` )
        load_lists()
    } )
    const [ file, set_file ] = useState( null ) // a backup waiting for its destination
    const here = useRef( true ) // moved on while it downloaded: no sheet over another page
    here.current = useIsFocused()
    const [ fetching, set_fetching ] = useState( null ) // its name: one at a time, so the sheet never swaps files
    const save_backup = attempt( async name => {
        set_fetching( name )
        try {
            const json = await api( `/api/snapshots/${ encodeURIComponent( name ) }` )
            if( here.current ) set_file( { name: `dolist-backup-${ name.replaceAll( `:`, `-` ) }`, json } )
        } finally {
            set_fetching( null )
        }
    } )

    // Started without a connection: the server hasn't said who we are yet, but this phone holds a session
    if( !account && get_token() ) return <Rows title="Sync"><Row title="Sync" note={ SYNC_STATUS[ status === `off` ? `offline` : status ] } /></Rows>

    if( !signed_in ) return <Rows title="Sync">
        <Row title="Sync across devices" note={ status === `signed_out` ? SYNC_STATUS.signed_out : `Sign in to see your tasks everywhere. They stay on this device either way.` }
            action={ <Button icon={ LogIn } onPress={ () => router.push( `/signin` ) }>Sign in</Button> }
        />
    </Rows>

    return <><Rows title="Sync">
        <Row title="Sync" note={ SYNC_STATUS[ status ] ?? status } action={ status === `other_account` && <Button onPress={ switch_account }>Use here</Button> } />

        <Row title="Email" note={ account.email ?? `None yet. Add one to sign in with an email code.` }>
            { !account.email && !email_sent_to && <View style={ { gap: 8 } }>
                <Input value={ new_email } label="New email" placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" onChangeText={ set_new_email } onSubmitEditing={ send_email } />
                <Button icon={ Mail } disabled={ !new_email.trim() } onPress={ send_email }>Add email</Button>
            </View> }
            { email_sent_to && <View style={ { gap: 8 } }>
                <Input value={ email_code } label="Code from the email" placeholder={ `Code sent to ${ email_sent_to }` } autoCapitalize="characters" autoComplete="one-time-code" autoCorrect={ false } onChangeText={ set_email_code } onSubmitEditing={ confirm_email } />
                <Button kind="primary" disabled={ !email_code.trim() } onPress={ confirm_email }>Confirm</Button>
                <Button kind="link" onPress={ () => {
                    set_email_sent_to( null )
                    set_email_code( `` )
                } }
                >Change email</Button>
            </View> }
        </Row>

        { passkeys.map( key => <Row key={ key.id } title={ `Passkey: ${ key.label }` } note={ `Added ${ when( key.created ) }${ key.last_used ? `, last used ${ when( key.last_used ) }` : `` }` }
            action={ <Button icon={ Trash2 } label={ `Remove passkey ${ key.label }` } onPress={ () => remove_passkey( key ) }>Remove</Button> }
        /> ) }
        { passkeys_supported() && <Row key="add-passkey" title={ passkeys.length ? `Another passkey` : `Passkey` } note="Sign in with your fingerprint, face or device PIN."
            action={ <Button icon={ Fingerprint } onPress={ add_passkey }>Add</Button> }
        /> }

        { devices.map( device => {
            const self = device.id === account?.session_id
            return <Row key={ device.id } title={ `${ device.label }${ self ? ` (this device)` : `` }` } note={ `Signed in ${ when( device.created ) }` }
                action={ <Button icon={ self ? LogOut : Trash2 } label={ self ? `Sign out` : `Sign out ${ device.label }` } onPress={ () => revoke( device ) }>Sign out</Button> }
            />
        } ) }

        <Row key="backups" title="Backups" note="Nightly, last 30 kept. To restore, save one and use Import file below: tasks in the backup return as they were then, tasks added since stay."
            action={ <Button icon={ Save } onPress={ back_up }>Back up</Button> }
        />
        { backups.slice( 0, 5 ).map( ( { name, uploaded } ) => <Row key={ name } title={ when( Date.parse( uploaded ) ) }
            action={ <Button icon={ Download } busy={ fetching === name } disabled={ !!fetching } label={ `Save backup ${ when( Date.parse( uploaded ) ) }` } onPress={ () => save_backup( name ) }>Save</Button> }
        /> ) }
    </Rows>{ file && <SaveFile file={ file } on_close={ () => set_file( null ) } /> }</>
}
