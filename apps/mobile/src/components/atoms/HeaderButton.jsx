import { Pressable, View } from 'react-native'
import T from './T'
import { themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    face: { flexDirection: `row`, alignItems: `center`, gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 999 },
    on: { backgroundColor: c.accent_tint },
    count: { minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 5, alignItems: `center`, justifyContent: `center`, backgroundColor: c.accent_strong },
} ) )

/**
 * Quiet pill for a Page header's actions (Filter, Sort): tinted while open or in use.
 * @param {{ icon: Function, label: string, active?: boolean, count?: number }} props - count = badge, hidden at 0
 */
export default function HeaderButton( { icon: Icon, label, active, count = 0, children, ...props } ) {
    const c = use_theme()
    const styles = use_styles()
    const tone = active ? `accent_strong` : `muted`
    return <Pressable { ...props } hitSlop={ 6 } accessibilityRole="button" accessibilityLabel={ count ? `${ label }, ${ count } active` : label } accessibilityState={ { expanded: !!active } }
        style={ ( { pressed } ) => [ styles.face, ( active || pressed ) && styles.on ] }
    >
        <Icon size={ 17 } strokeWidth={ 1.5 } color={ c[ tone ] } />
        <T tone={ tone } size={ 15 }>{ children }</T>
        { count > 0 && <View style={ styles.count }><T tone="page" size={ 12 } weight={ 700 }>{ count }</T></View> }
    </Pressable>
}
