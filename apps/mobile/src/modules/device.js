import Storage from 'expo-sqlite/kv-store'

// Small per-device values (theme, tab order, drafts): what localStorage is on the web. Synchronous, and never throws

export const read = key => {
    try {
        return Storage.getItemSync( key )
    } catch {
        return null
    }
}

// Answers whether it's saved
export const write = ( key, value ) => {
    try {
        if( value === null || value === `` ) Storage.removeItemSync( key )
        else Storage.setItemSync( key, value )
        return true
    } catch ( error ) {
        console.warn( `device storage:`, error?.message )
        return false
    }
}

export const read_json = ( key, fallback ) => {
    try {
        return JSON.parse( read( key ) ) ?? fallback
    } catch {
        return fallback
    }
}
export const write_json = ( key, value ) => write( key, JSON.stringify( value ) )
