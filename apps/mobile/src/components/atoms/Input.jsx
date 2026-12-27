import { TextInput } from 'react-native'
import { use_submit } from '../../hooks/use_submit'
import { themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    input: { minHeight: 46, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: c.line, borderRadius: c.radius, backgroundColor: c.surface, color: c.fg, fontFamily: `Nunito-Regular`, fontSize: 16 },
} ) )

// Plain one-line field; the ref is the TextInput
export default function Input( { ref, style, label, ...props } ) {
    const c = use_theme()
    const submit = use_submit( props )
    return <TextInput ref={ ref } accessibilityLabel={ label } placeholderTextColor={ c.faint } selectionColor={ c.accent } cursorColor={ c.accent_strong } { ...props } onSubmitEditing={ submit } style={ [ use_styles().input, style ] } />
}
