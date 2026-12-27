import { Pressable } from 'react-native'
import { themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    face: { width: 36, height: 36, borderRadius: 18, alignItems: `center`, justifyContent: `center` },
    on: { backgroundColor: c.accent_tint },
} ) )

/**
 * Round icon button: a 36 px face inside a 48 px target. The label is what screen readers say.
 * @param {{ icon: Function, label: string, active?: boolean, tone?: string, size?: number }} props - active = tinted (open, or in use)
 */
export default function IconButton( { icon: Icon, label, active, tone = `muted`, size = 19, style, disabled, ...props } ) {
    const c = use_theme()
    const styles = use_styles()
    return <Pressable { ...props } disabled={ disabled } hitSlop={ 6 } accessibilityRole="button" accessibilityLabel={ label } accessibilityState={ { selected: !!active, disabled: !!disabled } }
        style={ ( { pressed } ) => [ styles.face, ( active || pressed ) && styles.on, disabled && { opacity: .3 }, style ] }
    >
        <Icon size={ size } strokeWidth={ 1.5 } color={ c[ active ? `accent_strong` : tone ] } />
    </Pressable>
}
