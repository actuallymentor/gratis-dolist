import * as SecureStore from 'expo-secure-store'
import Storage from 'expo-sqlite/kv-store'

// The session token lives in the keychain / keystore, on this device only (never in a backup)
const KEY = `dolist-session`
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }

// iOS keeps keychain items when an app is deleted: a fresh install starts signed out
const INSTALLED = `dolist:installed`
const first_start = () => {
    try {
        if( Storage.getItemSync( INSTALLED ) ) return false
        SecureStore.deleteItemAsync( KEY, OPTIONS ).catch( () => {} )
        Storage.setItemSync( INSTALLED, `1` )
        return true
    } catch {
        return false // unreadable isn't fresh: never sign out over it
    }
}

// A keystore that can't be read means signed out, never an app that won't start: the tasks don't need it
const saved_token = () => {
    try {
        return SecureStore.getItem( KEY, OPTIONS )
    } catch {
        return null
    }
}

let token = first_start() ? null : saved_token()
export const get_token = () => token

export const set_token = async next => {
    if( !next ) token = null
    if( next ) await SecureStore.setItemAsync( KEY, next, OPTIONS )
    else await SecureStore.deleteItemAsync( KEY, OPTIONS )
    token = next // signed in only once it's kept: a restart would undo it
}
