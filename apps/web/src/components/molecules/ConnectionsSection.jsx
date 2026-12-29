import { useEffect, useRef, useState } from 'react'
import { Copy, KeyRound, Trash2, Unplug } from 'lucide-react'
import toast from 'react-hot-toast'
import { API_HELP, connection_note } from '@dolist/app'
import { api } from '../../modules/sync'
import { use_app_store } from '../../stores/app'

const icon = { size: 16, strokeWidth: 1.5, 'aria-hidden': true }

const copy = async text => {
    const copied = await navigator.clipboard?.writeText( text ).then( () => true, () => false )
    toast( copied ? `Copied` : `Couldn't copy. Select the text instead.` )
}

/**
 * Settings → Connections: the address AI apps connect to, the connected ones, and API keys for everything else.
 * They open all tasks, never the account. Renders rows for the parent's <Rows>; needs an account (one mount per account).
 */
export default function ConnectionsSection() {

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
        load()

        // Back from connecting an app in another tab
        const refresh = () => document.visibilityState === `visible` && load()
        document.addEventListener( `visibilitychange`, refresh )
        return () => document.removeEventListener( `visibilitychange`, refresh )
    }, [] )

    // A typed name or a key not copied yet: no automatic app update may reload it away
    const mark_unsaved = use_app_store( state => state.mark_unsaved )
    const pending = !!name.trim() || !!new_key
    useEffect( () => {
        mark_unsaved( `api-key`, pending )
        return () => mark_unsaved( `api-key`, false )
    }, [ pending, mark_unsaved ] )

    const attempt = action => async ( ...args ) => {
        try {
            await action( ...args )
        } catch ( error ) {
            toast.error( error.message )
        }
    }

    const create_key = attempt( async event => {
        event.preventDefault()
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

    const revoke_key = attempt( async key => {
        if( !confirm( `Revoke “${ key.name }”? Whatever uses it can't reach your tasks any more.` ) ) return
        await api( `/api/keys/${ key.id }`, { method: `DELETE` } )
        set_new_key( shown => shown?.id === key.id ? null : shown )
        toast( `Key revoked` )
        load()
    } )

    const disconnect = attempt( async app => {
        if( !confirm( `Disconnect ${ app.name }? It can't reach your tasks any more.` ) ) return
        await api( `/api/apps?id=${ encodeURIComponent( app.id ) }`, { method: `DELETE` } )
        toast( `Disconnected ${ app.name }` )
        load()
    } )

    const address = `${ location.origin }/mcp`

    return <>
        { failed && <div className="row">
            <span role="alert">Couldn't load your connections<small>What's connected may be missing here.</small></span>
            <button onClick={ load }>Try again</button>
        </div> }
        <div className="row">
            <span>AI apps<small>ChatGPT, Claude and others can read and change your tasks. Add this MCP server there:<br /><code>{ address }</code></small></span>
            <button onClick={ () => copy( address ) } aria-label="Copy MCP server address"><Copy { ...icon } /> Copy</button>
        </div>
        { apps.map( app => <div className="row" key={ app.id } data-app={ app.name }>
            <span>{ app.name }<small>{ connection_note( app ) }</small></span>
            <button onClick={ () => disconnect( app ) } aria-label={ `Disconnect ${ app.name }` }><Unplug { ...icon } /> Disconnect</button>
        </div> ) }

        <div className="row">
            <span>API keys<small>For scripts, Shortcuts and automations. A key opens all your tasks, so keep it to yourself. <a className="inline" href={ API_HELP } target="_blank" rel="noreferrer">How to use one</a></small></span>
            <form onSubmit={ create_key }>
                <input className="email" value={ name } onChange={ ( { target: { value } } ) => set_name( value ) } placeholder="What is it for?" aria-label="API key name" maxLength={ 60 } autoComplete="off" />
                <button disabled={ busy || !name.trim() }><KeyRound { ...icon } /> Create</button>
            </form>
        </div>
        { new_key && <div className="row">
            <span role="status">Your new key<small>Copy it now, it won't be shown again.<br /><code data-new-key>{ new_key.key }</code></small></span>
            <button onClick={ () => copy( new_key.key ) } aria-label="Copy API key"><Copy { ...icon } /> Copy</button>
        </div> }
        { keys.map( key => <div className="row" key={ key.id } data-key={ key.name }>
            <span>{ key.name }<small>{ connection_note( key ) }</small></span>
            <button onClick={ () => revoke_key( key ) } aria-label={ `Revoke ${ key.name }` }><Trash2 { ...icon } /> Revoke</button>
        </div> ) }
    </>
}
