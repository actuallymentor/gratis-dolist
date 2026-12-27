import { getRandomValues, randomUUID } from 'expo-crypto'

// Task ids come from crypto.getRandomValues, which React Native doesn't have
globalThis.crypto ??= {}
globalThis.crypto.getRandomValues ??= getRandomValues
globalThis.crypto.randomUUID ??= randomUUID
