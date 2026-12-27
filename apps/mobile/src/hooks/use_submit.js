import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/**
 * Done pressed right after the last letter arrives before React has drawn that letter, so a submit handler would read
 * text that misses it. This takes the text the event carries, and submits once it's in.
 * @param {{ value: string, onChangeText?: Function, onSubmitEditing?: Function }} props - of a text field
 * @returns {Function|undefined} its onSubmitEditing
 */
export const use_submit = ( { value, onChangeText, onSubmitEditing } ) => {

    const [ submits, set_submits ] = useState( 0 )
    const latest = useRef( null )
    const sent = useRef( null )
    useLayoutEffect( () => {
        latest.current = onSubmitEditing
    } )
    useEffect( () => {
        if( submits ) latest.current?.()
    }, [ submits ] )

    return onSubmitEditing && ( ( { nativeEvent: { text } } ) => {

        // A second Done before the emptied field has redrawn repeats what was just sent
        if( !value && text && text === sent.current ) return
        sent.current = text
        if( text !== undefined && text !== value ) onChangeText?.( text )
        set_submits( count => count + 1 )
    } )
}
