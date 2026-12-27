import { View } from 'react-native'
import Button from './Button'
import T from './T'
import { themed } from '../../modules/theme'

const use_styles = themed( c => ( {
    card: { gap: 9, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: c.line, borderRadius: c.radius, backgroundColor: c.surface },
    actions: { flexDirection: `row`, flexWrap: `wrap`, gap: 8, marginTop: 4 },
} ) )

// Inline editor of a project or label: its fields, then Save / Cancel / Delete
export default function EditCard( { error, on_save, on_cancel, on_delete, delete_label, children } ) {
    const styles = use_styles()
    return <View style={ styles.card }>
        { children }
        { error && <T tone="bad" size={ 14 } accessibilityLiveRegion="polite">{ error }</T> }
        <View style={ styles.actions }>
            <Button kind="primary" onPress={ on_save }>Save</Button>
            <Button onPress={ on_cancel }>Cancel</Button>
            <Button kind="danger" onPress={ on_delete }>{ delete_label }</Button>
        </View>
    </View>
}
