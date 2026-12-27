import { useMemo } from 'react'
import { Platform, TextInput } from 'react-native'
import { use_projects } from '@dolist/store/react'
import { hex_of, segments_of } from '@dolist/app'
import T from './T'
import { use_submit } from '../../hooks/use_submit'
import { soft, use_theme } from '../../modules/theme'

/**
 * One-line field that colors the shorthand the grammar will read (and strip on save).
 * The colored pieces are the field's own content, so they always line up with the caret.
 * @param {object} props
 * @param {string} props.value
 * @param {object[]} props.spans - parse_quick_add spans ( start, end, unknown )
 * Other props go to the TextInput; the ref is the TextInput.
 */
export default function ShorthandField( { ref, value, spans, label, style, ...props } ) {

    const c = use_theme()
    const submit = use_submit( { value, ...props } )
    const projects = use_projects()
    const color_of = useMemo( () => new Map( projects.filter( ( { color } ) => hex_of( color ) ).map( ( { id, color } ) => [ id, hex_of( color ) ] ) ), [ projects ] )

    // A known #project shows in its own color; unknown names are dotted, a not in red, operators plain
    const look = ( { type, unknown, id } ) => {
        if( type === `project` && !unknown && color_of.has( id ) ) return { color: c.fg, backgroundColor: soft( color_of.get( id ), .18 ) }
        if( type === `error` ) return { color: c.bad, textDecorationLine: `underline` }
        if( type === `not` ) return { color: c.bad }
        if( type === `op` ) return { color: c.fg, backgroundColor: c.sunk }
        if( type === `paren` ) return { color: c.muted }
        if( unknown ) return { color: c.muted, textDecorationLine: `underline`, textDecorationStyle: `dotted` }
        return { color: c.accent_strong }
    }

    const field = {
        ref, autoComplete: `off`, accessibilityLabel: label, placeholderTextColor: c.faint, selectionColor: c.accent, cursorColor: c.accent_strong, ...props, onSubmitEditing: submit,
        style: [ { flex: 1, minHeight: 44, paddingVertical: 8, paddingHorizontal: 0, color: c.fg, fontFamily: `Nunito-Medium`, fontSize: 16 }, style ],
    }

    // The browser preview's inputs can't hold styled text: plain there
    if( Platform.OS === `web` ) return <TextInput { ...field } value={ value } />

    return <TextInput { ...field }>
        { value ? segments_of( value, spans ).map( ( { text, span }, index ) => <T key={ index } tone="inherit" style={ span ? look( span ) : { color: c.fg } }>{ text }</T> ) : null }
    </TextInput>
}
