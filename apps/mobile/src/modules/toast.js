import { AccessibilityInfo } from 'react-native'
import { use_app_store } from '../stores/app'

const VISIBLE = 3
const DURATION = 5_000
const timers = new Map()
let counter = 0

export const dismiss = id => {
    clearTimeout( timers.get( id ) )
    timers.delete( id )
    use_app_store.setState( ( { toasts } ) => ( { toasts: toasts.filter( toast => toast.id !== id ) } ) )
}

/**
 * Shows a short message, spoken by screen readers. The same id replaces its earlier toast;
 * newer ones push out older ones, never an error.
 * @param {string} message
 * @param {{ id?: string, undo?: Function, action?: { label: string, run: Function }, tone?: `error`, duration?: number }} [options] - undo = adds an Undo button, action = any other
 */
export const toast = ( message, { id = `toast-${ counter++ }`, undo, action = undo && { label: `Undo`, run: undo }, tone, duration = DURATION } = {} ) => {
    clearTimeout( timers.get( id ) )
    timers.set( id, setTimeout( () => dismiss( id ), duration ) )
    use_app_store.setState( ( { toasts } ) => ( { toasts: [ { id, message, action, tone }, ...toasts.filter( toast => toast.id !== id ) ].filter( ( { tone }, index ) => index < VISIBLE || tone === `error` ) } ) )
    AccessibilityInfo.announceForAccessibility( message )
}
toast.error = ( message, options ) => toast( message, { ...options, tone: `error` } )
