import { Pressable, View } from 'react-native'
import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics'
import { soft, use_theme } from '../../modules/theme'

// Round completion toggle, tinted by priority (1 = most urgent). 20 px circle, 48 px target
export default function Check( { priority, done = false, label, on_press, style } ) {

    const c = use_theme()
    const color = c[ `p${ priority || 4 }` ]
    const press = () => {
        impactAsync( ImpactFeedbackStyle.Light ).catch( () => {} )
        on_press()
    }

    return <Pressable onPress={ press } hitSlop={ 14 } accessibilityRole="checkbox" accessibilityLabel={ label } accessibilityState={ { checked: done } } style={ style }>
        { ( { pressed } ) => <View style={ {
            width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: color, alignItems: `center`, justifyContent: `center`,
            backgroundColor: priority && priority < 3 ? soft( color, .09 ) : undefined,
        } }
        >
            { ( pressed || done ) && <View style={ { width: 10, height: 10, borderRadius: 5, backgroundColor: color } } /> }
        </View> }
    </Pressable>
}
