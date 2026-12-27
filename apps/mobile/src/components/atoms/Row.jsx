import { View } from 'react-native'
import T from './T'
import { themed } from '../../modules/theme'

const use_styles = themed( c => ( {
    row: { gap: 10, paddingVertical: 13, paddingHorizontal: 14 },
    line: { flexDirection: `row`, alignItems: `center`, gap: 12 },
    rows: { borderWidth: 1, borderColor: c.line_soft, borderRadius: c.radius, backgroundColor: c.surface },
    split: { height: 1, backgroundColor: c.line_soft },
} ) )

/**
 * One setting: name + small explanation on the left, its control on the right (`action`), anything bigger below (children).
 */
export default function Row( { title, note, action, children } ) {
    const styles = use_styles()
    return <View style={ styles.row }>
        <View style={ styles.line }>
            <View style={ { flex: 1 } }>
                <T weight={ 500 }>{ title }</T>
                { !!note && <T tone="muted" size={ 14 }>{ note }</T> }
            </View>
            { action }
        </View>
        { children }
    </View>
}

// A titled group of rows, thin lines between them
export function Rows( { title, children } ) {
    const styles = use_styles()
    return <View style={ { marginBottom: 22 } }>
        { title && <T head size={ 17 } accessibilityRole="header" style={ { marginBottom: 10 } }>{ title }</T> }
        <View style={ styles.rows }>
            { [ children ].flat( Infinity ).filter( Boolean ).map( ( row, index ) => <View key={ row.key ?? index }>{ index > 0 && <View style={ styles.split } /> }{ row }</View> ) }
        </View>
    </View>
}
