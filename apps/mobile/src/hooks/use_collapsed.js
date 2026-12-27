import { useCallback, useState } from 'react'
import { read_json, write_json } from '../modules/device'

// Which projects are folded: a per-device convenience, like the web's sidebar
const KEY = `dolist:projects-collapsed`

/**
 * Folded project ids, remembered on this device
 * @returns {[ Set<string>, ( id: string ) => void ]} collapsed ids, toggle
 */
export const use_collapsed = () => {

    const [ collapsed, set_collapsed ] = useState( () => new Set( read_json( KEY, [] ) ) )

    const toggle = useCallback( id => set_collapsed( current => {
        const next = new Set( current )
        if( !next.delete( id ) ) next.add( id )
        write_json( KEY, [ ...next ] )
        return next
    } ), [] )

    return [ collapsed, toggle ]
}
