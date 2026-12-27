import { useState } from 'react'
import { Platform } from 'react-native'
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import Button from '../components/atoms/Button'
import Sheet from '../components/atoms/Sheet'
import { use_theme } from '../modules/theme'

// Floating dates: the calendar works in this phone's own days, never through UTC
const iso_of = date => `${ date.getFullYear() }-${ String( date.getMonth() + 1 ).padStart( 2, `0` ) }-${ String( date.getDate() ).padStart( 2, `0` ) }`
const date_of = iso => {
    if( !iso ) return new Date()
    const [ year, month, day ] = iso.split( `-` ).map( Number )
    return new Date( year, month - 1, day, 12 )
}

/**
 * The system's own calendar: a dialog on Android, a sheet with the inline calendar on iOS.
 * @param {( iso: string ) => void} on_pick
 * @returns {[ ( iso?: string ) => void, React.ReactNode ]} open( starting date ), and what to render
 */
export const use_date_picker = on_pick => {

    const c = use_theme()
    const [ value, set_value ] = useState( null ) // iOS: the date on the open sheet

    const open = iso => {
        if( Platform.OS !== `android` ) return set_value( date_of( iso ) )
        DateTimePickerAndroid.open( { value: date_of( iso ), mode: `date`, onValueChange: ( _, date ) => date && on_pick( iso_of( date ) ) } )
    }

    const sheet = value && <Sheet label="Pick a date" on_close={ () => set_value( null ) }>
        <DateTimePicker value={ value } mode="date" display="inline" accentColor={ c.accent_strong } onValueChange={ ( _, date ) => date && set_value( date ) } />
        <Button kind="primary" onPress={ () => {
            set_value( null )
            on_pick( iso_of( value ) )
        } }
        >Set date</Button>
    </Sheet>

    return [ open, sheet ]
}
