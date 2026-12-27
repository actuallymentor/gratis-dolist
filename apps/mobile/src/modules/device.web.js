// Browser preview of the app: localStorage stands in for the device's key-value store

export const read = key => localStorage.getItem( key )
export const write = ( key, value ) => value === null || value === `` ? localStorage.removeItem( key ) : localStorage.setItem( key, value )
export const read_json = ( key, fallback ) => {
    try {
        return JSON.parse( read( key ) ) ?? fallback
    } catch {
        return fallback
    }
}
export const write_json = ( key, value ) => write( key, JSON.stringify( value ) )
