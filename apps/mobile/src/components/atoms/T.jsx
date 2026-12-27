import { Text } from 'react-native'
import { use_theme } from '../../modules/theme'

const BODY = { 400: `Nunito-Regular`, 500: `Nunito-Medium`, 600: `Nunito-SemiBold`, 700: `Nunito-Bold` }
const HEAD = { 500: `Montserrat-Medium`, 600: `Montserrat-SemiBold` }

/**
 * All text in the app. Follows the system text size.
 * @param {object} props
 * @param {string} [props.tone] - a theme color name: `fg` (default), `muted`, `accent_strong`, `bad`…; `inherit` inside another T
 * @param {number} [props.weight] - 400 | 500 | 600 | 700
 * @param {boolean} [props.head] - heading font
 */
export default function T( { tone = `fg`, size = 16, weight = 400, head, style, ...props } ) {
    const c = use_theme()
    const face = tone === `inherit` ? {} : { color: c[ tone ], fontSize: size, fontFamily: head ? HEAD[ weight ] ?? HEAD[ 500 ] : BODY[ weight ] }
    return <Text { ...props } style={ [ face, style ] } />
}
