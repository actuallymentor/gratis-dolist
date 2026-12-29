import { useEffect, useRef } from 'react'
import { Animated, PanResponder, Pressable, View } from 'react-native'
import { CircleAlert, X } from 'lucide-react-native'
import T from '../atoms/T'
import { dismiss } from '../../modules/toast'
import { themed, use_theme } from '../../modules/theme'
import { use_app_store } from '../../stores/app'

const use_styles = themed( c => ( {
    stack: { position: `absolute`, left: 16, right: 16, alignItems: `center`, gap: 8, zIndex: 50 },
    pill: {
        flexDirection: `row`, alignItems: `center`, gap: 8, maxWidth: `100%`, minHeight: 44, paddingLeft: 16, paddingRight: 4, borderRadius: 22, backgroundColor: c.fg,
        shadowColor: `#000`, shadowOpacity: .15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 4,
    },
    action: { minHeight: 44, justifyContent: `center`, paddingHorizontal: 10 },
    close: { width: 40, height: 44, alignItems: `center`, justifyContent: `center`, opacity: .65 },
} ) )

// Dragged this far sideways, a toast is dismissed; less springs back
const SWIPE_AWAY = 70

const Toast = ( { id, message, action, tone } ) => {

    const c = use_theme()
    const styles = use_styles()
    const shown = useRef( new Animated.Value( 0 ) ).current
    const x = useRef( new Animated.Value( 0 ) ).current
    useEffect( () => {
        Animated.timing( shown, { toValue: 1, duration: 200, useNativeDriver: true } ).start()
    }, [ shown ] )

    const pan = useRef( PanResponder.create( {
        onMoveShouldSetPanResponder: ( _, { dx, dy } ) => Math.abs( dx ) > 6 && Math.abs( dx ) > Math.abs( dy ),
        onPanResponderMove: ( _, { dx } ) => x.setValue( dx ),
        onPanResponderRelease: ( _, { dx } ) => Math.abs( dx ) < SWIPE_AWAY
            ? Animated.spring( x, { toValue: 0, useNativeDriver: true } ).start()
            : Animated.timing( x, { toValue: Math.sign( dx ) * 480, duration: 160, useNativeDriver: true } ).start( () => dismiss( id ) ),
        onPanResponderTerminate: () => Animated.spring( x, { toValue: 0, useNativeDriver: true } ).start(),
    } ) ).current

    return <Animated.View { ...pan.panHandlers } style={ [ styles.pill, { opacity: shown, transform: [ { translateX: x } ] } ] }>
        { tone === `error` && <CircleAlert size={ 18 } strokeWidth={ 1.5 } color={ c.page } /> }
        <T tone="page" size={ 15 } style={ { flexShrink: 1, paddingVertical: 8 } }>{ message }</T>
        { action && <Pressable style={ styles.action } accessibilityRole="button" onPress={ () => {
            action.run()
            dismiss( id )
        } }
        ><T tone="page" size={ 15 } weight={ 700 } style={ { textDecorationLine: `underline` } }>{ action.label }</T></Pressable> }
        <Pressable style={ styles.close } accessibilityRole="button" accessibilityLabel="Dismiss" onPress={ () => dismiss( id ) }><X size={ 16 } strokeWidth={ 2 } color={ c.page } /></Pressable>
    </Animated.View>
}

/**
 * Toasts, top center, clear of the lists you read; × or a sideways swipe dismisses. Each screen shows the same
 * ones, so they're visible above a modal screen too.
 * @param {{ top: number }} props - where the screen's content starts
 */
export default function Toasts( { top } ) {
    const toasts = use_app_store( state => state.toasts )
    return <View style={ [ use_styles().stack, { top: top + 8 } ] } pointerEvents="box-none">
        { toasts.map( toast => <Toast key={ toast.id } { ...toast } /> ) }
    </View>
}
