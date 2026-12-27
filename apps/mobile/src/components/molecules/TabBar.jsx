import { Pressable, View } from 'react-native'
import { usePathname, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import T from '../atoms/T'
import { read_draft } from '../../modules/drafts'
import { themed, use_theme } from '../../modules/theme'
import { use_app_store } from '../../stores/app'
import { NAV_ITEMS } from './nav_items'

const use_styles = themed( c => ( {
    bar: { flexDirection: `row`, borderTopWidth: 1, borderTopColor: c.line_soft, backgroundColor: c.page, paddingHorizontal: 6 },
    tab: { flex: 1, height: 58, gap: 3, alignItems: `center`, justifyContent: `center` },
    line: { position: `absolute`, top: -1, height: 3, width: `50%`, backgroundColor: c.accent, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
} ) )

/**
 * Bottom tabs on every screen, project and label pages included: icon and name, a top line on the active one. Add opens the add sheet.
 */
export default function TabBar() {

    const c = use_theme()
    const styles = use_styles()
    const router = useRouter()
    const path = usePathname()
    const { bottom } = useSafeAreaInsets()
    const { order, hidden } = use_app_store( state => state.tabs )
    const visit_search = use_app_store( state => state.visit_search )
    const open_quick_add = use_app_store( state => state.set_quick_add_open )

    // Pages pushed on top (a project, a label) go away first, so a tab always lands on its own page
    const go = to => {
        if( router.canDismiss() ) router.dismissAll()
        router.navigate( to )
        if( to === `/search` ) visit_search()
    }

    // Something shared still waits for an answer: Capture has it, and a box for new tasks too.
    // Not from a project's page (its Add files into that project), nor from Capture itself
    const elsewhere = path !== `/` && !/^\/(projects|horizons)\/./.test( path )
    const add = () => elsewhere && read_draft( `shares` ) ? go( `/` ) : open_quick_add( true )

    return <View style={ [ styles.bar, { paddingBottom: bottom } ] } accessibilityRole="tablist">
        { order.filter( key => NAV_ITEMS[ key ] && !hidden.includes( key ) ).map( key => {
            const { to, label, Icon } = NAV_ITEMS[ key ]
            const tone = to ? `muted` : `accent_strong`
            const active = !!to && ( path === to || path.startsWith( `${ to }/` ) )
            return <Pressable key={ key } style={ styles.tab } accessibilityRole={ to ? `tab` : `button` } accessibilityLabel={ label } accessibilityState={ { selected: active } }
                onPress={ () => to ? go( to ) : add() }
            >
                { active && <View style={ styles.line } /> }
                <Icon size={ 22 } strokeWidth={ to ? 1.5 : 2 } color={ active ? c.fg : c[ tone ] } />
                <T size={ 11 } tone={ active ? `fg` : tone } numberOfLines={ 1 } maxFontSizeMultiplier={ 1.2 }>{ to ? label : `Add` }</T>
            </Pressable>
        } ) }
    </View>
}
