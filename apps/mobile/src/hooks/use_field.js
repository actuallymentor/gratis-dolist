import { useState } from 'react'

/**
 * Edit buffer for one field. Follows the stored value (a change from another device) until the user edits it,
 * so committing an untouched field never writes stale text over newer data.
 * @param {string} stored
 * @returns {[ string, Function, boolean, Function ]} value, setter, dirty (edited, not yet stored),
 *   settle( stored_text ) to call after saving, since what's stored may be normalised (trimmed, re-worded)
 */
export const use_field = stored => {
    const [ field, set_field ] = useState( { value: stored, base: stored } )

    // Stored value moved: adopt it unless the user holds a different edit (render-phase derived state)
    if( field.base !== stored && ( field.value === field.base || field.value === stored ) ) set_field( { value: stored, base: stored } )

    const set_value = value => set_field( current => ( { ...current, value } ) )
    const settle = value => set_field( { value, base: value } )
    return [ field.value, set_value, field.value !== field.base, settle ]
}
