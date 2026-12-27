import { useRef } from 'react'
import { ScrollView, TextInput } from 'react-native'

// Under the field: a row of suggestions
const ROOM = 56

/**
 * ScrollView for pages with fields low down: when the keyboard shrinks it, or the page grows while typing, the field
 * you're in scrolls back into view. Never past the field's own top, so a long note doesn't jump to its end.
 * @param {object} props - ScrollView props
 * @param {{ current: View }} [props.show] - a row to scroll to once, as soon as it's laid out
 */
export default function FormScroll( { show, ...props } ) {

    const scroll = useRef( null )
    const offset = useRef( 0 )

    const shown = useRef( false )

    const reveal = () => {
        const row = !shown.current && show?.current
        if( row ) shown.current = true
        const field = row || TextInput.State.currentlyFocusedInput()
        if( !field || !scroll.current ) return

        // A focused field outside this page ( a sheet's ) measures above or inside the view, so it moves nothing
        scroll.current.getNativeScrollRef().measureInWindow( ( _x, view_top, _w, view_height ) => field.measureInWindow( ( _fx, top, _fw, height ) => {
            const hidden = Math.min( top + height + ROOM - view_top - view_height, top - view_top )
            if( hidden > 0 ) scroll.current?.scrollTo( { y: offset.current + hidden } )
        } ) )
    }

    return <ScrollView ref={ scroll } keyboardShouldPersistTaps="handled" scrollEventThrottle={ 16 } { ...props }
        onLayout={ reveal } onContentSizeChange={ reveal }
        onScroll={ ( { nativeEvent } ) => {
            offset.current = nativeEvent.contentOffset.y
        } }
    />
}
