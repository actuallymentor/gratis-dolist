import { Pressable, View } from 'react-native'
import T from './T'
import { themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    row: { flex: 1, flexDirection: `row`, alignItems: `center`, gap: 9, minHeight: 48, paddingHorizontal: 10, marginLeft: -10, borderRadius: c.radius_sm },
    dot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
    pressed: { backgroundColor: c.sunk },
} ) )

// A list row that opens a page: name + quiet count. `color` = a dot before it, a faint ring when null
export default function NavRow( { count, color, on_press, children } ) {
    const c = use_theme()
    const styles = use_styles()
    return <Pressable onPress={ on_press } accessibilityRole="link" accessibilityLabel={ count ? `${ children }, ${ count } tasks` : children } style={ ( { pressed } ) => [ styles.row, pressed && styles.pressed ] }>
        { color !== undefined && <View style={ [ styles.dot, { borderColor: color || c.line, backgroundColor: color || `transparent` } ] } /> }
        <T style={ { flexShrink: 1 } }>{ children }</T>
        { !!count && <T tone="faint" size={ 14 }>{ count }</T> }
    </Pressable>
}
