import * as SecureStore from 'expo-secure-store'
import { read, write } from './device'

// The session token lives in the keychain / keystore, on this device only (never in a backup)
const KEY = `dolist-session`
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }

// iOS keeps keychain items when an app is deleted: a fresh install starts signed out
const INSTALLED = `dolist:installed`
const fresh = !read( INSTALLED )
if( fresh ) {
    SecureStore.deleteItemAsync( KEY, OPTIONS ).catch( () => {} )
    write( INSTALLED, `1` )
}


// A keystore that can't be read means signed out, never an app that won't start: the tasks don't need it
const saved_token = () => {
    try {
        return SecureStore.getItem( KEY, OPTIONS )
    } catch {
        return null
    }
}

let token = fresh ? null : saved_token()
export const get_token = () => token

export const set_token = async next => {
    token = next
    if( next ) await SecureStore.setItemAsync( KEY, next, OPTIONS )
    else await SecureStore.deleteItemAsync( KEY, OPTIONS )
}
