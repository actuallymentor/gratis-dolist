import { getRandomValues, randomUUID } from 'expo-crypto'

// Task ids come from crypto.getRandomValues, which React Native doesn't have
globalThis.crypto ??= {}
globalThis.crypto.getRandomValues ??= getRandomValues
globalThis.crypto.randomUUID ??= randomUUID

// Hermes has no Intl.RelativeTimeFormat. Date labels (@dolist/core resolve_date_label) only ask it for the days around
// today, and the app speaks English
Intl.RelativeTimeFormat ??= class {
    format( days ) {
        return { '-1': `yesterday`, 0: `today`, 1: `tomorrow` }[ days ] ?? ( days < 0 ? `${ -days } days ago` : `in ${ days } days` )
    }
}
