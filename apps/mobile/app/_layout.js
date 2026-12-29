import { useEffect } from 'react'
import { View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { DatabaseZap, TriangleAlert } from 'lucide-react-native'
import { StoreProvider } from '@dolist/store/react'
import Button from '../src/components/atoms/Button'
import EmptyState from '../src/components/atoms/EmptyState'
import { BODY, Header } from '../src/components/molecules/Page'
import QuickAddSheet from '../src/components/molecules/QuickAddSheet'
import Welcome from '../src/components/molecules/Welcome'
import { use_dolist } from '../src/hooks/use_dolist'
import { use_shares } from '../src/hooks/use_shares'
import { use_shortcuts } from '../src/hooks/use_shortcuts'
import { dolist } from '../src/modules/dolist'
import { local_owner } from '../src/modules/session'
import { use_theme } from '../src/modules/theme'
import { get_new_app, new_app_to_announce } from '../src/modules/updates'
import { toast } from '../src/modules/toast'
import { use_app_store } from '../src/stores/app'

SplashScreen.preventAutoHideAsync()

// Pages opened by a link still have the tabs underneath, so Back has somewhere to go
export const unstable_settings = { initialRouteName: `(tabs)` }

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

    const status = use_dolist()
    useEffect( () => {
        if( status === `loading` ) return
        SplashScreen.hideAsync()
    }, [ status ] )

    // Told once, so not behind the welcome screen
    const welcomed = use_app_store( state => state.welcomed )
    useEffect( () => {
        if( status !== `ready` || !welcomed && !local_owner() ) return
        new_app_to_announce().then( new_app => {
            if( !new_app ) return
            const { too_old, version, url, label } = new_app
            toast( too_old ? `This Dolist is too old to update itself${ url ? `` : `. See Settings` }` : `Dolist ${ version } is out`, { action: url && { label, run: () => get_new_app( new_app ) }, duration: 10_000 } )
        } )
    }, [ status, welcomed ] )

    // Every failed save surfaces; the message that was waiting on it fails too
    useEffect( () => dolist.on_save_error( () => toast.error( `Some changes couldn't be saved on this device. Free up some space and try again.`, { id: `save-error`, duration: 10_000 } ) ), [] )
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
