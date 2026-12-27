import { useEffect, useState } from 'react'
import { AppState } from 'react-native'

const two = number => String( number ).padStart( 2, `0` )
const iso_today = () => {
    const now = new Date()
    return `${ now.getFullYear() }-${ two( now.getMonth() + 1 ) }-${ two( now.getDate() ) }`
}

/**
 * Today's floating ISO date, rolling over at local midnight and on return (timers sleep with the phone).
 */
export const use_today = () => {

    const [ today, set_today ] = useState( iso_today )

    useEffect( () => {
        const refresh = () => set_today( iso_today() )
        const now = new Date()
        const timer = setTimeout( refresh, new Date( now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1 ) - now )
        const app = AppState.addEventListener( `change`, state => state === `active` && refresh() )
        return () => {
            clearTimeout( timer )
            app.remove()
        }
    }, [ today ] )

    return today
}
