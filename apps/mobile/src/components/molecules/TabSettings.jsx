import { Switch, View } from 'react-native'
import { ArrowDown, ArrowUp } from 'lucide-react-native'

import Button from '../atoms/Button'
import IconButton from '../atoms/IconButton'
import Sheet from '../atoms/Sheet'
import T from '../atoms/T'
import { use_theme } from '../../modules/theme'
import { default_tabs, use_app_store } from '../../stores/app'
import { NAV_ITEMS } from './nav_items'

/**
 * Tab bar settings: switch what shows, reorder with the arrows. Settings can't be hidden: it's the way back here.
 */
export default function TabSettings( { on_close } ) {

    const c = use_theme()
    const { order, hidden } = use_app_store( state => state.tabs )
    const set_tabs = use_app_store( state => state.set_tabs )
    const keys = order.filter( key => NAV_ITEMS[ key ] )

    const toggle = key => set_tabs( { order, hidden: hidden.includes( key ) ? hidden.filter( item => item !== key ) : [ ...hidden, key ] } )
    const shift = ( index, step ) => {
        const next = [ ...keys ]
        ;[ next[ index ], next[ index + step ] ] = [ next[ index + step ], next[ index ] ]
        set_tabs( { order: next, hidden } )
    }

    return <Sheet label="Tab bar" title="Choose what shows in the tab bar, and in which order." on_close={ on_close }>
        { keys.map( ( key, index ) => {
            const { label, Icon, pinned } = NAV_ITEMS[ key ]
            return <View key={ key } style={ { flexDirection: `row`, alignItems: `center`, gap: 10, minHeight: 52, paddingHorizontal: 10 } }>
                <Icon size={ 19 } strokeWidth={ 1.5 } color={ c.muted } />
                <T style={ { flex: 1 } }>{ label }</T>
                <IconButton icon={ ArrowUp } label={ `Move ${ label } up` } disabled={ index === 0 } onPress={ () => shift( index, -1 ) } />
                <IconButton icon={ ArrowDown } label={ `Move ${ label } down` } disabled={ index === keys.length - 1 } onPress={ () => shift( index, 1 ) } />
                <Switch value={ pinned || !hidden.includes( key ) } disabled={ pinned } onValueChange={ () => toggle( key ) } accessibilityLabel={ `Show ${ label }` } trackColor={ { true: c.accent, false: c.line } } thumbColor={ c.surface } />
            </View>
        } ) }
        <View style={ { flexDirection: `row`, justifyContent: `space-between`, marginTop: 10 } }>
            <Button onPress={ () => set_tabs( default_tabs() ) }>Reset</Button>
            <Button kind="primary" onPress={ on_close }>Done</Button>
        </View>
    </Sheet>
}

