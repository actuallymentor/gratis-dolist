import { Pressable } from 'react-native'
import T from './T'
import { themed } from '../../modules/theme'

const use_styles = themed( c => ( {
    row: { flex: 1, flexDirection: `row`, alignItems: `center`, gap: 9, minHeight: 48, paddingHorizontal: 10, marginLeft: -10, borderRadius: c.radius_sm },
    pressed: { backgroundColor: c.sunk },
} ) )

// A list row that opens a page: name + quiet count
export default function NavRow( { count, on_press, children } ) {
    const styles = use_styles()
    return <Pressable onPress={ on_press } accessibilityRole="link" accessibilityLabel={ count ? `${ children }, ${ count } tasks` : children } style={ ( { pressed } ) => [ styles.row, pressed && styles.pressed ] }>
        <T style={ { flexShrink: 1 } }>{ children }</T>
        { !!count && <T tone="faint" size={ 14 }>{ count }</T> }
    </Pressable>
}
