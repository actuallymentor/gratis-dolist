import { useEffect, useRef, useState } from 'react'
import { Alert, AppState, Clipboard, Linking, View } from 'react-native'
import { Copy, KeyRound, Trash2, Unplug } from 'lucide-react-native'
import { API_HELP, connection_note } from '@dolist/app'
import Button from '../atoms/Button'
import Input from '../atoms/Input'
import Row, { Rows } from '../atoms/Row'
import { ORIGIN, api } from '../../modules/session'
import { toast } from '../../modules/toast'
import { use_app_store } from '../../stores/app'

const copy = text => {
    Clipboard.setString( text )
    toast( `Copied` )
}

/**
 * Settings → Connections: the address AI apps connect to, the connected ones, and API keys for everything else.
 * They open all tasks, never the account. Needs an account; one mount per sign-in, so no key ever shows under another account.
 */
export default function ConnectionRows() {

    const signed_in = use_app_store( state => !!state.account?.signed_in )
    const [ apps, set_apps ] = useState( [] )
    const [ keys, set_keys ] = useState( [] )
    const [ name, set_name ] = useState( `` )
    const [ new_key, set_new_key ] = useState( null )
    const [ busy, set_busy ] = useState( false )
    const [ failed, set_failed ] = useState( false )

    // A failed load keeps what was shown, and says so: "nothing connected" must be true.
    // Only the newest counts: a slow older reply would bring back a key that was just revoked
    const newest = useRef( 0 )
    const load = async () => {
        const turn = ++newest.current
        const [ apps, keys ] = await Promise.allSettled( [ api( `/api/apps` ), api( `/api/keys` ) ] )
        if( turn !== newest.current ) return
        if( apps.value ) set_apps( apps.value )
        if( keys.value ) set_keys( keys.value )
        set_failed( !apps.value || !keys.value )
    }
    useEffect( () => {
        if( !signed_in ) return
        load()

        // Back from connecting one in the ChatGPT app
        const app = AppState.addEventListener( `change`, state => state === `active` && load() )
        return () => app.remove()
    }, [ signed_in ] )

    const attempt = action => async ( ...args ) => {
        try {
            await action( ...args )
        } catch ( error ) {
            toast.error( error.message )
        }
    }

    const create_key = attempt( async () => {
        if( busy || !name.trim() ) return
        set_busy( true )
        try {
            set_new_key( await api( `/api/keys`, { method: `POST`, body: { name, full_access: true } } ) )
            set_name( `` )
            load()
        } finally {
            set_busy( false )
        }
    } )

    const ask = ( title, message, label, action ) => Alert.alert( title, message, [
        { text: `Cancel`, style: `cancel` },
        { text: label, style: `destructive`, onPress: attempt( action ) },
    ] )

    const revoke_key = key => ask( `Revoke “${ key.name }”?`, `Whatever uses it can't reach your tasks any more.`, `Revoke`, async () => {
        await api( `/api/keys/${ key.id }`, { method: `DELETE` } )
        set_new_key( shown => shown?.id === key.id ? null : shown )
        toast( `Key revoked` )
        load()
    } )

    const disconnect = app => ask( `Disconnect ${ app.name }?`, `It can't reach your tasks any more.`, `Disconnect`, async () => {
        await api( `/api/apps?id=${ encodeURIComponent( app.id ) }`, { method: `DELETE` } )
        toast( `Disconnected ${ app.name }` )
        load()
    } )

    if( !signed_in ) return null
    const address = `${ ORIGIN }/mcp`

    return <Rows title="Connections">
        { failed && <Row key="failed" title="Couldn't load your connections" note="What's connected may be missing here." action={ <Button onPress={ load }>Try again</Button> } /> }
        <Row key="address" title="AI apps" note={ `ChatGPT, Claude and others can read and change your tasks. Add this MCP server there: ${ address }` }
            action={ <Button icon={ Copy } label="Copy MCP server address" onPress={ () => copy( address ) }>Copy</Button> }
        />
        { apps.map( app => <Row key={ app.id } title={ app.name } note={ connection_note( app ) }
            action={ <Button icon={ Unplug } label={ `Disconnect ${ app.name }` } onPress={ () => disconnect( app ) }>Disconnect</Button> }
        /> ) }

        <Row key="keys" title="API keys" note="For scripts, Shortcuts and automations. A key opens all your tasks, so keep it to yourself.">
            <View style={ { gap: 8 } }>
                <Input value={ name } label="API key name" placeholder="What is it for?" maxLength={ 60 } onChangeText={ set_name } onSubmitEditing={ create_key } />
                <Button icon={ KeyRound } disabled={ busy || !name.trim() } onPress={ create_key }>Create key</Button>
                <Button kind="link" onPress={ () => Linking.openURL( API_HELP ) }>How to use one</Button>
            </View>
        </Row>
        { new_key && <Row key="new" title="Your new key" note={ `Copy it now, it won't be shown again. ${ new_key.key }` }
            action={ <Button icon={ Copy } label="Copy API key" onPress={ () => copy( new_key.key ) }>Copy</Button> }
        /> }
        { keys.map( key => <Row key={ key.id } title={ key.name } note={ connection_note( key ) }
            action={ <Button icon={ Trash2 } label={ `Revoke ${ key.name }` } onPress={ () => revoke_key( key ) }>Revoke</Button> }
        /> ) }
    </Rows>
}
