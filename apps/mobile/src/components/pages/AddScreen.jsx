import { useEffect } from 'react'
import { BackHandler, Pressable, StyleSheet, ToastAndroid, View } from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { plain_text } from '@dolist/core'
import { StoreProvider } from '@dolist/store/react'
import { SheetPanel } from '../atoms/Sheet'
import QuickAdd from '../molecules/QuickAdd'
import { use_dolist } from '../../hooks/use_dolist'
import { dolist } from '../../modules/dolist'

// Closes this screen only: Android's own Back, which ends in the home screen
const close = () => BackHandler.exitApp()

// The home screen has no place for our toasts, so the last word is the system's. Before closing: Android drops messages
// from an app that isn't on screen
const close_with = message => {
    ToastAndroid.show( message, ToastAndroid.LONG )
    close()
}

function AddSheet() {

    const { bottom } = useSafeAreaInsets()
    const status = use_dolist()
    useEffect( () => {
        if( status === `failed` ) close_with( `Dolist couldn't read your tasks. Open it for more.` )
    }, [ status ] )

    if( status !== `ready` ) return null

    return <StoreProvider store={ dolist.store }>
        <View style={ { flex: 1, justifyContent: `flex-end` } }>
            <Pressable style={ StyleSheet.absoluteFill } onPress={ close } accessibilityRole="button" accessibilityLabel="Close" />
            <SheetPanel label="New task" bottom={ bottom }>
                <QuickAdd takes_over draft="widget" on_added={ title => close_with( `Added “${ plain_text( title ) }”` ) } on_failed={ close_with } />
            </SheetPanel>
        </View>
    </StoreProvider>
}

/**
 * The home-screen widget's add sheet (Android), a second root beside the router's: it opens over the home screen
 * without the rest of the app. Backdrop, keyboard room and the first letters are native: native/java/AddActivity.kt.
 */
export default function AddScreen() {
    return <SafeAreaProvider style={ { backgroundColor: `transparent` } }><AddSheet /></SafeAreaProvider>
}
