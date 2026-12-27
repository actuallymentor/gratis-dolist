import { View } from 'react-native'
import { FILTER_HELP } from '@dolist/app'
import Button from '../atoms/Button'
import Sheet from '../atoms/Sheet'
import T from '../atoms/T'

// A negating ! (before anything but a digit) in red, so it reads at a glance
const term_of = text => text.split( /(!(?=[^\d\s]))/ ).map( ( part, index ) => part === `!` ? <T key={ index } tone="bad" weight={ 700 }>!</T> : part )

/**
 * The filter bar's ⓘ: the syntax on one sheet
 */
export default function FilterHelp( { on_close } ) {
    return <Sheet label="Filter syntax" on_close={ on_close }>
        <View style={ { paddingHorizontal: 10, gap: 6 } }>
            <T head size={ 20 } accessibilityRole="header">Filtering with shorthand</T>
            <T tone="muted">Type what you would type when adding a task. Terms combine with and; several priorities mean any of them. Put <T tone="bad" weight={ 700 }>!</T> in front of any term to flip it. Mixing and with or needs ( ).</T>
            { FILTER_HELP.map( ( [ title, rows ] ) => <View key={ title } style={ { marginTop: 10, gap: 8 } }>
                <T tone="muted" size={ 13 } weight={ 600 }>{ title }</T>
                { rows.map( ( [ term, text ] ) => <View key={ term }>
                    <T tone="accent_strong" size={ 15 } weight={ 700 }>{ term_of( term ) }</T>
                    <T size={ 15 }>{ text }</T>
                </View> ) }
            </View> ) }
            <T tone="muted" size={ 14 } style={ { marginTop: 10 } }>Prefer buttons? The sliders button opens controls that write these terms for you.</T>
            <Button kind="primary" onPress={ on_close } style={ { alignSelf: `flex-end` } }>Got it</Button>
        </View>
    </Sheet>
}
