import { useEffect, useState } from 'react'
import { Keyboard, Platform } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

// iOS says it before the keyboard moves, Android once it has
const [ SHOW, HIDE ] = Platform.OS === `ios` ? [ `keyboardWillShow`, `keyboardWillHide` ] : [ `keyboardDidShow`, `keyboardDidHide` ]

/**
 * Height the on-screen keyboard covers, 0 while it's away. Android leaves the system button bar below it out of its
 * number, though our pages run under that bar: added back here.
 * @returns {number}
 */
export const use_keyboard = () => {
    const { bottom } = useSafeAreaInsets()
    const [ height, set_height ] = useState( 0 )
    useEffect( () => {
        const shown = Keyboard.addListener( SHOW, ( { endCoordinates } ) => set_height( endCoordinates.height ) )
        const hidden = Keyboard.addListener( HIDE, () => set_height( 0 ) )
        return () => {
            shown.remove()
            hidden.remove()
        }
    }, [] )
    return height && height + ( Platform.OS === `android` ? bottom : 0 )
}
