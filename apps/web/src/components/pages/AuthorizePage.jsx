import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import toast from 'react-hot-toast'
import Page from '../atoms/Page'
import SignInPage, { Card } from './SignInPage'
import { use_app_store } from '../../stores/app'
import { api, refresh_account } from '../../modules/sync'

/**
 * Another app (ChatGPT, Claude, …) asks for the user's tasks: who it is, what it gets, yes or no. The app opens this page with
 * its request in the URL; the Worker checks it and says where to send the browser afterwards.
 */
export default function AuthorizePage() {

    const account = use_app_store( state => state.account )
    const session_checked = use_app_store( state => state.session_checked )
    const { search } = useLocation()
    const navigate = useNavigate()
    const query = search.slice( 1 )

    const [ asking, set_asking ] = useState( null )
    const [ error, set_error ] = useState( null )
    const [ busy, set_busy ] = useState( false )
    const [ tries, set_tries ] = useState( 1 )
    const signed_in = !!account?.signed_in

    // Also after signing in elsewhere (an email link opens its own tab): this one follows and carries on
    useEffect( () => {
        if( !signed_in ) return
        let is_current = true
        set_asking( null )
        set_error( null )
        api( `/api/authorize?${ query }` ).then(
            result => is_current && set_asking( result ),
            failure => is_current && set_error( failure.message ),
        )
        return () => {
            is_current = false
        }
    }, [ signed_in, account?.user_id, query, tries ] )

    const answer = async allow => {
        if( busy ) return
        set_busy( true )
        try {
            const { redirect_to } = await api( `/api/authorize`, { method: `POST`, body: { query, allow, user_id: account.user_id, full_access: true } } )
            location.assign( redirect_to ) // stays busy: this page is on its way out
        } catch ( failure ) {
            toast.error( failure.message )
            set_busy( false )
        }
    }

    if( !account && session_checked ) return <Page title="Connect an app">
        <Card>
            <p role="alert">Couldn't reach Dolist. Check your connection.</p>
            <button onClick={ refresh_account }>Try again</button>
        </Card>
    </Page>
    if( !account ) return <Page title="Connect an app"><Card><p role="status">Checking your account…</p></Card></Page>
    if( !signed_in ) return <SignInPage subtitle="to connect an app" on_done={ () => {} } />

    if( error ) return <Page title="Can't connect this app">
        <Card>
            <p role="alert">{ error }</p>
            <button className="primary" onClick={ () => set_tries( tries + 1 ) }>Try again</button>
            <button onClick={ () => navigate( `/horizons`, { replace: true } ) }>Go to Dolist</button>
        </Card>
    </Page>

    if( !asking ) return <Page title="Connect an app"><Card><p role="status">Checking which app this is…</p></Card></Page>

    // The name is the app's own claim, proven only when it names itself by a page on its own site (`domain`).
    // Where the browser goes back to is a fact, so that is always shown
    const { name, domain, returns_to, on_this_device } = asking
    return <Page title={ `Connect ${ name }?` }>
        <Card>
            <p><strong>{ name }</strong> will be able to read, add, change and delete your tasks and projects. It can't get into your account.</p>
            <dl>
                <dt>Your account</dt><dd>{ account.email ?? `Signed in with a passkey` }</dd>
                <dt>App</dt><dd>{ domain ?? `Name not verified` }</dd>
                <dt>Goes back to</dt><dd>{ on_this_device ? `An app on this device` : returns_to }</dd>
            </dl>
            <p>Only allow this if you just started it yourself. You can disconnect it in Settings.</p>
            <button className="primary" onClick={ () => answer( true ) } disabled={ busy }>Allow</button>
            <button onClick={ () => answer( false ) } disabled={ busy }>Cancel</button>
        </Card>
    </Page>
}
