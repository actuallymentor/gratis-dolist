import { View } from 'react-native'
import T from './T'
import { themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    box: { alignItems: `center`, gap: 8, paddingVertical: 44, paddingHorizontal: 20, borderWidth: 1, borderStyle: `dashed`, borderColor: c.line, borderRadius: c.radius },
} ) )

// Calm placeholder for a list with nothing in it
export default function EmptyState( { icon: Icon, title, children } ) {
    const c = use_theme()
    return <View style={ use_styles().box }>
        <Icon size={ 28 } strokeWidth={ 1.5 } color={ c.faint } />
        <T weight={ 600 } style={ { textAlign: `center` } }>{ title }</T>
        { children && <T tone="muted" size={ 15 } style={ { textAlign: `center`, maxWidth: 300 } }>{ children }</T> }
    </View>
}
