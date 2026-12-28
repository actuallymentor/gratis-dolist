import { useEffect } from 'react'
import * as QuickActions from 'expo-quick-actions'

// Long-press the app icon: the same two shortcuts the web app installs
const SHORTCUTS = [
    { id: `add`, title: `Add task`, icon: `compose`, params: { href: `/` } },
    { id: `triage`, title: `Triage`, icon: `task`, params: { href: `/triage` } },
]

/**
 * Sets the home-screen shortcuts and opens the page of the one that was used.
 * On Android they arrive as links (plugins/intents.js): opening them here is for iOS, and for APKs up to 1.0.16.
 * @param {object} router
 * @param {boolean} ready - pages can be opened
 */
export const use_shortcuts = ( router, ready ) => {
    useEffect( () => {
        if( !ready ) return
        QuickActions.setItems( SHORTCUTS ).catch( () => {} )
        const open = action => action?.params?.href && router.navigate( action.params.href )
        open( QuickActions.initial )
        const listener = QuickActions.addListener( open )
        return () => listener.remove()
    }, [ router, ready ] )
}
