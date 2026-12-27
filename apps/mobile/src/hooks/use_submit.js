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
    useLayoutEffect( () => {
        latest.current = onSubmitEditing
    } )
    useEffect( () => {
        if( submits ) latest.current?.()
    }, [ submits ] )

    return onSubmitEditing && ( ( { nativeEvent: { text } } ) => {
        if( text !== undefined && text !== value ) onChangeText?.( text )
        set_submits( count => count + 1 )
    } )
}
