import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Fingerprint, Mail, UserPlus } from 'lucide-react-native'
import Button from '../atoms/Button'
import Input from '../atoms/Input'
import T from '../atoms/T'
import Page, { BODY, Header } from '../molecules/Page'
import { create_passkey, email_sign_in, passkey_sign_in, passkeys_supported, send_email_link } from '../../modules/session'
import { toast } from '../../modules/toast'

/**
 * Sign in or create an account: a code by email, or a passkey where the phone can. Without an account the app works
 * the same, on this device only.
 */
export default function SignInPage() {

    const router = useRouter()
    const [ email, set_email ] = useState( `` )
    const [ sent_to, set_sent_to ] = useState( null )
    const [ code, set_code ] = useState( `` )
    const [ busy, set_busy ] = useState( null ) // the action running
    const [ offer_passkey, set_offer_passkey ] = useState( false )
    const supported = passkeys_supported()

    // Done: Settings shows sync, devices and passkeys
    const finish = message => {
        toast( message )
        if( router.canDismiss() ) router.dismissAll()
        router.replace( `/settings` )
    }

    // Runs one action at a time; errors become a toast
    const run = ( name, action ) => async () => {
        if( busy ) return
        set_busy( name )
        try {
            await action()
        } catch ( error ) {
            toast.error( error.message )
        } finally {
            set_busy( null )
        }
    }

    const send = run( `send`, async () => {
        if( !email.trim() ) return
        const { sent_to } = await send_email_link( email.trim() )
        set_sent_to( sent_to )
    } )

    // Email sign-in done: offer a passkey once, so next time is one tap
    const use_code = run( `code`, async () => {
        if( !code.trim() ) return
        const result = await email_sign_in( { email: sent_to, code: code.trim() } )
        if( supported ) return set_offer_passkey( true )
        finish( result.created ? `Account created. Syncing.` : `Signed in. Syncing.` )
    } )

    const with_passkey = run( `passkey`, async () => await passkey_sign_in() && finish( `Signed in. Syncing.` ) )
    const new_with_passkey = run( `new`, async () => await create_passkey( true ) && finish( `Account created. Syncing.` ) )
    const add_passkey = run( `add`, async () => await create_passkey( false ) && finish( `Passkey added. Syncing.` ) )

    const or = words => <T tone="muted" size={ 14 } style={ { textAlign: `center` } }>{ words }</T>

    if( offer_passkey ) return <Page><ScrollView contentContainerStyle={ BODY }>
        <Header title="Signed in" />
        <View style={ { gap: 12 } }>
            <T>Add a passkey so next time you sign in with your fingerprint, face or device PIN. No email needed.</T>
            <Button kind="primary" icon={ Fingerprint } busy={ busy === `add` } onPress={ add_passkey }>Add a passkey</Button>
            <Button onPress={ () => finish( `Signed in. Syncing.` ) }>Not now</Button>
        </View>
    </ScrollView></Page>

    return <Page><ScrollView contentContainerStyle={ BODY } keyboardShouldPersistTaps="handled">
        <Header title="Sign in" subtitle="or create an account" back="/settings" />
        <View style={ { gap: 12 } }>
            <T>An account syncs your tasks across devices. Without one, everything still works on this device.</T>

            { supported && <>
                <Button kind="primary" icon={ Fingerprint } busy={ busy === `passkey` } onPress={ with_passkey }>Sign in with a passkey</Button>
                { or( `or use email` ) }
            </> }

            { !sent_to && <>
                <T tone="muted" size={ 14 } weight={ 600 }>Email</T>
                <Input value={ email } label="Email" placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={ false } returnKeyType="send" onChangeText={ set_email } onSubmitEditing={ send } />
                <Button kind={ supported ? undefined : `primary` } icon={ Mail } busy={ busy === `send` } disabled={ !email.trim() } onPress={ send }>Email me a code</Button>
            </> }

            { sent_to && <>
                <T accessibilityLiveRegion="polite">Sent to { sent_to }. Type the code from that email here:</T>
                <Input value={ code } label="Code from the email" autoFocus autoCapitalize="characters" autoComplete="one-time-code" autoCorrect={ false } returnKeyType="done" onChangeText={ set_code } onSubmitEditing={ use_code } style={ { fontSize: 20, letterSpacing: 2 } } />
                <Button kind="primary" busy={ busy === `code` } disabled={ !code.trim() } onPress={ use_code }>Sign in</Button>
                <Button kind="link" onPress={ () => {
                    set_sent_to( null )
                    set_code( `` )
                } }
                >Use another email</Button>
            </> }

            { supported && !sent_to && <>
                { or( `new here?` ) }
                <Button icon={ UserPlus } busy={ busy === `new` } onPress={ new_with_passkey }>Create an account with a passkey</Button>
            </> }
            <T tone="muted" size={ 15 }>An email code also creates your account if you don't have one.</T>
        </View>
    </ScrollView></Page>
}
