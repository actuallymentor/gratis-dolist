import { View } from 'react-native'
import { GRAMMAR_HELP, SEARCH_HELP } from '@dolist/app'
import Sheet from '../atoms/Sheet'
import T from '../atoms/T'

/**
 * What the capture line and search understand: the web app's cheatsheet, minus its keyboard keys
 */
export default function GrammarHelp( { on_close } ) {
    return <Sheet label="Shorthand" title="Shorthand" on_close={ on_close }>
        <View style={ { paddingHorizontal: 10, gap: 6 } }>
            { [ [ `Add a task`, GRAMMAR_HELP ], [ `Search and filter`, SEARCH_HELP ] ].map( ( [ title, rows ] ) => <View key={ title } style={ { marginTop: 10, gap: 8 } }>
                <T tone="muted" size={ 13 } weight={ 600 }>{ title }</T>
                { rows.map( ( [ term, text ] ) => <View key={ term }>
                    <T tone="accent_strong" size={ 15 } weight={ 700 }>{ term }</T>
                    <T size={ 15 }>{ text }</T>
                </View> ) }
            </View> ) }
        </View>
    </Sheet>
}
