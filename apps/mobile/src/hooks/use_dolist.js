import { useEffect, useState } from 'react'
import { dolist } from '../modules/dolist'
import { begin_sync, follow_device } from '../modules/session'

// The app and the widget's add sheet share one runtime: whichever is first starts following the phone, for good. The
// connection outlives them too, so it still needs to hear about lost networks and long pauses
let following = null
const follow = () => {
    following ??= follow_device()
}

/**
 * Opens the local tasks, then starts sync.
 * @returns {`loading`|`ready`|`failed`} failed = local data can't be read: never run (and autosave) on an empty store then
 */
export const use_dolist = () => {

    const [ status, set_status ] = useState( `loading` )

    // Sync starts only on a store that loaded: merging into an unread store could push emptiness
    useEffect( () => {
        dolist.ready.then( () => {
            set_status( `ready` )
            begin_sync()
        } ).catch( () => set_status( `failed` ) )
    }, [] )

    // Network and foreground can start sync too, so they wait for the store as well
    useEffect( () => {
        if( status === `ready` ) follow()
    }, [ status ] )
    return status
}
