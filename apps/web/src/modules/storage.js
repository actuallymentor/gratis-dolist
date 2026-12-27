/**
 * This browser's small per-device values. Private mode can refuse them: reads give null, writes are skipped.
 */
export const storage = {
    get: key => {
        try {
            return localStorage.getItem( key )
        } catch {
            return null
        }
    },
    set: ( key, value ) => {
        try {
            localStorage.setItem( key, value )
        } catch { /* best effort */ }
    },
}
