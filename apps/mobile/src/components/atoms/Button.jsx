import { ActivityIndicator, Pressable } from 'react-native'
import T from './T'
import { themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    face: { flexDirection: `row`, alignItems: `center`, justifyContent: `center`, gap: 7, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.page },
    primary: { backgroundColor: c.accent_strong, borderColor: `transparent` },
    link: { borderColor: `transparent`, backgroundColor: `transparent`, paddingHorizontal: 8 },
    pressed: { opacity: .7 },
    disabled: { opacity: .5 },
} ) )

/**
 * Pill button with a label.
 * @param {object} props
 * @param {`primary`|`link`|`danger`} [props.kind] - default: quiet outline
 * @param {Function} [props.icon] - Lucide icon
 */
export default function Button( { kind, icon: Icon, children, busy, disabled, label, style, ...props } ) {
    const c = use_theme()
    const styles = use_styles()
    const tone = { primary: `page`, link: `accent_strong`, danger: `bad` }[ kind ] ?? `fg`
    return <Pressable { ...props } disabled={ disabled || busy } accessibilityRole="button" accessibilityLabel={ label } accessibilityState={ { disabled: !!( disabled || busy ), busy: !!busy } }
        style={ ( { pressed } ) => [ styles.face, styles[ kind ], pressed && styles.pressed, disabled && styles.disabled, style ] }
    >
        { busy ? <ActivityIndicator size="small" color={ c[ tone ] } /> : Icon && <Icon size={ 17 } strokeWidth={ 1.5 } color={ c[ tone ] } /> }
        <T tone={ tone } size={ 15 } weight={ 500 }>{ children }</T>
    </Pressable>
}
