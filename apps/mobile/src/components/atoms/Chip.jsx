import { View } from 'react-native'
import T from './T'
import { themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    chip: { flexDirection: `row`, alignItems: `center`, gap: 5, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.sunk, borderWidth: 1, borderColor: `transparent` },
    unknown: { borderColor: c.line, borderStyle: `dashed`, backgroundColor: `transparent` },
} ) )

// Small rounded token for a parsed quick-add part. tone colors its icon; unknown = would be created; conflict = overruled
export default function Chip( { icon: Icon, tone = `muted`, unknown, conflict, children } ) {
    const c = use_theme()
    const styles = use_styles()
    return <View style={ [ styles.chip, unknown && styles.unknown ] }>
        <Icon size={ 13 } color={ c[ tone ] } />
        <T tone="muted" size={ 13 } weight={ 500 } style={ conflict && { textDecorationLine: `line-through` } }>{ children }</T>
    </View>
}
