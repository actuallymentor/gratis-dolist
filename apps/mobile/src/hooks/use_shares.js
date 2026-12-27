import { useEffect } from 'react'
import { AppState } from 'react-native'
import { getSharedPayloads } from 'expo-sharing'

/**
 * Something shared into the app that's already open: go to Capture, which picks it up. A share that starts the app
 * gets there by its link (+native-intent); one that finds it running arrives without.
 * @param {object} router
 */
export const use_shares = router => {
    useEffect( () => {
        const app = AppState.addEventListener( `change`, state => {
            if( state !== `active` ) return
            try {
                if( getSharedPayloads().length ) router.navigate( `/` )
            } catch {
                // no share support here (browser preview)
            }
        } )
        return () => app.remove()
    }, [ router ] )
}
