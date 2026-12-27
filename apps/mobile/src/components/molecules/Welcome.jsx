import { Image, Modal, ScrollView, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CalendarDays, Columns3, LogIn, RefreshCw } from 'lucide-react-native'
import Button from '../atoms/Button'
import T from '../atoms/T'
import { local_owner } from '../../modules/session'
import { use_theme } from '../../modules/theme'
import { use_app_store } from '../../stores/app'

const POINTS = [
    [ RefreshCw, `Sync across phone, laptop and tablet` ],
    [ CalendarDays, `Capture in plain words: “call mum tom at 5”` ],
    [ Columns3, `Plan by horizon: today, this week, this month` ],
]

/**
 * First launch: sign in, or continue without an account. Asked once per install; later it's in Settings, so opening
 * the app to jot something down is never interrupted.
 */
export default function Welcome() {

    const c = use_theme()
    const router = useRouter()
    const { top, bottom } = useSafeAreaInsets()
    const welcomed = use_app_store( state => state.welcomed )
    const set_welcomed = use_app_store( state => state.set_welcomed )
    if( welcomed || local_owner() ) return null

    const sign_in = () => {
        set_welcomed()
        router.push( `/signin` )
    }

    return <Modal visible statusBarTranslucent navigationBarTranslucent onRequestClose={ set_welcomed }>
        <ScrollView style={ { backgroundColor: c.page } } contentContainerStyle={ { flexGrow: 1, gap: 26, justifyContent: `center`, paddingTop: top + 24, paddingBottom: bottom + 24, paddingHorizontal: 28, width: `100%`, maxWidth: 520, alignSelf: `center` } }>
            <View style={ { flexDirection: `row`, alignItems: `center`, gap: 10 } }>
                <Image source={ require( `../../../assets/icon.png` ) } style={ { width: 32, height: 32, borderRadius: 8 } } accessibilityIgnoresInvertColors />
                <T head size={ 18 } weight={ 600 }>Dolist</T>
            </View>
            <View style={ { gap: 10 } }>
                <T head size={ 28 } accessibilityRole="header">Sign in to keep your tasks on every device</T>
                <T tone="muted" size={ 17 }>Works offline. Syncs when you're signed in.</T>
            </View>
            <View style={ { gap: 14 } }>
                { POINTS.map( ( [ Icon, words ] ) => <View key={ words } style={ { flexDirection: `row`, alignItems: `center`, gap: 12 } }>
                    <Icon size={ 19 } strokeWidth={ 1.5 } color={ c.accent_strong } /><T style={ { flexShrink: 1 } }>{ words }</T>
                </View> ) }
            </View>
            <View style={ { gap: 10 } }>
                <Button kind="primary" icon={ LogIn } onPress={ sign_in }>Sign in or create account</Button>
                <Button onPress={ set_welcomed }>Continue without login</Button>
                <T tone="muted" size={ 14 } style={ { textAlign: `center`, marginTop: 4 } }>Without an account, tasks stay on this device.</T>
            </View>
        </ScrollView>
    </Modal>
}
