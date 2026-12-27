import { Platform, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ArrowLeft } from 'lucide-react-native'
import IconButton from '../atoms/IconButton'
import T from '../atoms/T'
import TabBar from './TabBar'
import Toasts from './Toasts'
import { use_keyboard } from '../../hooks/use_keyboard'
import { themed } from '../../modules/theme'

// Lists and forms share these insets: content column, room under the last row
export const BODY = { paddingHorizontal: 16, paddingBottom: 32, width: `100%`, maxWidth: 720, alignSelf: `center` }

const use_styles = themed( c => ( {
    page: { flex: 1, backgroundColor: c.page },
    header: { flexDirection: `row`, flexWrap: `wrap`, alignItems: `center`, columnGap: 8, minHeight: 44, paddingTop: 16, paddingBottom: 14 },
    actions: { flexDirection: `row`, marginLeft: `auto`, gap: 4 },
} ) )

/**
 * A screen: safe area, content, tab bar (away while typing), toasts. The content brings its own scrolling.
 * @param {{ tabs?: boolean }} props - tabs = false on modal screens
 */
export default function Page( { tabs = true, children } ) {
    const router = useRouter()
    const { top } = useSafeAreaInsets()
    const keyboard = use_keyboard()

    // On iOS a modal is a card that starts below the status bar; opened by a link, with nothing under it, it fills the screen
    const is_card = !tabs && Platform.OS === `ios` && router.canGoBack()
    const start = is_card ? 12 : top

    return <View style={ [ use_styles().page, { paddingTop: start, paddingBottom: keyboard } ] }>
        <View style={ { flex: 1 } }>{ children }</View>
        { tabs && !keyboard && <TabBar /> }
        <Toasts top={ start } />
    </View>
}

/**
 * Page title with its actions. Scrolls with the content.
 * @param {{ title: string, subtitle?: string, back?: string, actions?: React.ReactNode }} props - back = where the arrow goes when there's no history (a link opened this page)
 */
export function Header( { title, subtitle, back, actions } ) {
    const router = useRouter()
    const styles = use_styles()
    return <View style={ styles.header }>
        { back && <IconButton icon={ ArrowLeft } label="Back" size={ 22 } tone="fg" style={ { marginLeft: -8 } } onPress={ () => router.canGoBack() ? router.back() : router.replace( back ) } /> }
        <T head size={ 26 } accessibilityRole="header" style={ { flexShrink: 1 } }>{ title }</T>
        { subtitle && <T tone="muted" size={ 15 } style={ { flexShrink: 1 } }>{ subtitle }</T> }
        { actions && <View style={ styles.actions }>{ actions }</View> }
    </View>
}
