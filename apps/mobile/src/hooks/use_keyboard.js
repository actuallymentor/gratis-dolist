import { useEffect, useState } from 'react'
import { Keyboard, Platform } from 'react-native'

// iOS says it before the keyboard moves, Android once it has
const [ SHOW, HIDE ] = Platform.OS === `ios` ? [ `keyboardWillShow`, `keyboardWillHide` ] : [ `keyboardDidShow`, `keyboardDidHide` ]

/**
 * Height the on-screen keyboard covers, 0 while it's away.
 * @returns {number}
 */
export const use_keyboard = () => {
    const [ height, set_height ] = useState( 0 )
    useEffect( () => {
        const shown = Keyboard.addListener( SHOW, ( { endCoordinates } ) => set_height( endCoordinates.height ) )
        const hidden = Keyboard.addListener( HIDE, () => set_height( 0 ) )
        return () => {
            shown.remove()
            hidden.remove()
        }
    }, [] )
    return height
}
