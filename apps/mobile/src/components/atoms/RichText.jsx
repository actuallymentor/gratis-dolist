import { memo } from 'react'
import { Linking, Platform } from 'react-native'
import { inline_markdown } from '@dolist/core'
import T from './T'
import { use_theme } from '../../modules/theme'

// Nested text sets only what differs, so size and color come from the line around it
const MARKS = {
    bold: { fontFamily: `Nunito-Bold` },
    italic: { fontFamily: `Nunito-Italic` },
    code: { fontFamily: Platform.select( { ios: `Menlo`, default: `monospace` } ), fontSize: 13.5 },
}

/**
 * Read-only inline markdown (core inline_markdown): links, bold, italic, code. Goes inside a T.
 */
function RichText( { text } ) {
    const c = use_theme()
    return inline_markdown( text ).map( ( { type, text: words, href }, key ) => {
        if( type === `link` ) return <T key={ key } tone="inherit" accessibilityRole="link" onPress={ () => Linking.openURL( href ).catch( () => {} ) } style={ { color: c.accent_strong, textDecorationLine: `underline` } }>{ words }</T>
        return <T key={ key } tone="inherit" style={ [ MARKS[ type ], type === `code` && { backgroundColor: c.sunk } ] }>{ words }</T>
    } )
}

export default memo( RichText )
