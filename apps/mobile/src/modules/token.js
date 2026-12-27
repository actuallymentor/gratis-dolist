import * as SecureStore from 'expo-secure-store'
import { read, write } from './device'

// The session token lives in the keychain / keystore, on this device only (never in a backup)
const KEY = `dolist-session`
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }

// iOS keeps keychain items when an app is deleted: a fresh install starts signed out
const INSTALLED = `dolist:installed`
if( !read( INSTALLED ) ) {
    SecureStore.deleteItemAsync( KEY, OPTIONS ).catch( () => {} )
    write( INSTALLED, `1` )
}

let token = read( INSTALLED ) ? SecureStore.getItem( KEY, OPTIONS ) : null
export const get_token = () => token

export const set_token = async next => {
    token = next
    if( next ) await SecureStore.setItemAsync( KEY, next, OPTIONS )
    else await SecureStore.deleteItemAsync( KEY, OPTIONS )
}
