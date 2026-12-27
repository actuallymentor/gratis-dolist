import { useEffect, useState } from 'react'
import { Platform, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { useFonts } from 'expo-font'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { DatabaseZap, TriangleAlert } from 'lucide-react-native'
import { StoreProvider } from '@dolist/store/react'
import Button from '../src/components/atoms/Button'
import EmptyState from '../src/components/atoms/EmptyState'
import { BODY, Header } from '../src/components/molecules/Page'
import QuickAddSheet from '../src/components/molecules/QuickAddSheet'
import Welcome from '../src/components/molecules/Welcome'
import { use_shares } from '../src/hooks/use_shares'
import { use_shortcuts } from '../src/hooks/use_shortcuts'
import { dolist } from '../src/modules/dolist'
import { begin_sync, follow_device } from '../src/modules/session'
import { use_theme } from '../src/modules/theme'
import { toast } from '../src/modules/toast'
import { follow_updates } from '../src/modules/updates'

SplashScreen.preventAutoHideAsync()

// Pages opened by a link still have the tabs underneath, so Back has somewhere to go
export const unstable_settings = { initialRouteName: `(tabs)` }

// Built into the app on phones; the browser preview loads them
const WEB_FONTS = Platform.OS !== `web` ? {} : {
    'Nunito-Regular': require( `../assets/fonts/Nunito-Regular.ttf` ),
    'Nunito-Medium': require( `../assets/fonts/Nunito-Medium.ttf` ),
    'Nunito-SemiBold': require( `../assets/fonts/Nunito-SemiBold.ttf` ),
    'Nunito-Bold': require( `../assets/fonts/Nunito-Bold.ttf` ),
    'Nunito-Italic': require( `../assets/fonts/Nunito-Italic.ttf` ),
    'Montserrat-Medium': require( `../assets/fonts/Montserrat-Medium.ttf` ),
    'Montserrat-SemiBold': require( `../assets/fonts/Montserrat-SemiBold.ttf` ),
}

// A screen that failed to draw: tasks are safe on disk, so offer the way back in
export function ErrorBoundary( { error, retry } ) {
    const c = use_theme()
    useEffect( () => {
        console.error( error )
        SplashScreen.hideAsync()
    }, [ error ] )
    return <View style={ { flex: 1, backgroundColor: c.page, paddingTop: 48 } }><View style={ BODY }>
        <Header title="Something went wrong" />
        <EmptyState icon={ TriangleAlert } title="This screen couldn't be shown">Your tasks are safe on this device. { error.message }</EmptyState>
        <Button kind="primary" onPress={ retry }>Try again</Button>
    </View></View>
}

export default function Root() {

    const c = use_theme()
    const router = useRouter()
    useFonts( WEB_FONTS )

    // `ready` rejects when local data can't be read: never run (and autosave) on an empty store then
    const [ status, set_status ] = useState( `loading` )
    useEffect( () => {

        // Sync starts only on a store that loaded: merging into an unread store could push emptiness
        dolist.ready.then( () => {
            set_status( `ready` )
            begin_sync()
        } ).catch( () => set_status( `failed` ) ).finally( () => SplashScreen.hideAsync() )

        const stops = [
            // Every failed save surfaces; the message that was waiting on it fails too
            dolist.on_save_error( () => toast.error( `Some changes couldn't be saved on this device. Free up some space and try again.`, { id: `save-error`, duration: 10_000 } ) ),
            follow_device(),
            follow_updates(),
        ]
        return () => stops.forEach( stop => stop() )
    }, [] )
    use_shortcuts( router, status === `ready` )
    use_shares( router )

    if( status === `loading` ) return null
    if( status === `failed` ) return <View style={ { flex: 1, backgroundColor: c.page, paddingTop: 48 } }><View style={ BODY }>
        <Header title="Can't open your tasks" />
        <EmptyState icon={ DatabaseZap } title="Local data couldn't be read">Nothing was changed or deleted. Close Dolist completely and open it again. If it keeps happening, check that your phone has free space.</EmptyState>
    </View></View>

    return <StoreProvider store={ dolist.store }>
        <StatusBar style={ c.dark ? `light` : `dark` } />
        <Stack screenOptions={ { headerShown: false, contentStyle: { backgroundColor: c.page } } }>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="task/[id]" options={ { presentation: `modal` } } />
        </Stack>
        <QuickAddSheet />
        <Welcome />
    </StoreProvider>
}
