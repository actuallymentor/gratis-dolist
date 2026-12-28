import { useEffect, useRef } from 'react'
import { AccessibilityInfo, Animated, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import T from './T'
import { use_keyboard } from '../../hooks/use_keyboard'
import { themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    backdrop: { ...StyleSheet.absoluteFill, backgroundColor: `#1a1a2e55` },
    sheet: { maxHeight: `88%`, width: `100%`, maxWidth: 560, alignSelf: `center`, backgroundColor: c.surface, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingTop: 10 },
    grip: { alignSelf: `center`, width: 36, height: 4, borderRadius: 2, backgroundColor: c.line, marginBottom: 8 },
    item: { flexDirection: `row`, alignItems: `center`, gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: c.radius_sm },
    pressed: { backgroundColor: c.accent_tint },
    rule: { height: 1, backgroundColor: c.line_soft, marginVertical: 6 },
} ) )

/**
 * The sheet itself, without what's around it. Its sizes are repeated in native/res/layout/add_sheet.xml.
 * @param {{ label: string, bottom: number }} props - bottom = what the system bar covers
 */
export function SheetPanel( { label, bottom, style, children } ) {
    const styles = use_styles()
    return <Animated.View accessibilityViewIsModal accessibilityLabel={ label } style={ [ styles.sheet, style ] }>
        <View style={ styles.grip } />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ { paddingHorizontal: 14, paddingBottom: bottom + 14 } }>{ children }</ScrollView>
    </Animated.View>
}

/**
 * Bottom sheet: menus, pickers and quick add. A tap outside or Back closes it; the keyboard pushes it up.
 * @param {{ label: string, title?: string, on_close: Function, scroll?: boolean }} props - render it only while open
 */
export default function Sheet( { label, title, on_close, children } ) {

    const styles = use_styles()
    const insets = useSafeAreaInsets()
    const bottom = use_keyboard() ? 0 : insets.bottom // the keyboard already covers the system bar
    const rise = useRef( new Animated.Value( 0 ) ).current
    useEffect( () => {
        AccessibilityInfo.isReduceMotionEnabled().then( calm => Animated.timing( rise, { toValue: 1, duration: calm ? 0 : 220, useNativeDriver: true } ).start() )
    }, [ rise ] )

    return <Modal transparent visible statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={ on_close }>
        <Animated.View style={ [ styles.backdrop, { opacity: rise } ] }><Pressable style={ { flex: 1 } } onPress={ on_close } accessibilityLabel="Close" /></Animated.View>
        <KeyboardAvoidingView behavior="padding" style={ { flex: 1, justifyContent: `flex-end` } } pointerEvents="box-none">
            <SheetPanel label={ label } bottom={ bottom } style={ { opacity: rise, transform: [ { translateY: rise.interpolate( { inputRange: [ 0, 1 ], outputRange: [ 40, 0 ] } ) } ] } }>
                { title && <T tone="muted" size={ 14 } style={ { paddingHorizontal: 12, paddingBottom: 6 } }>{ title }</T> }
                { children }
            </SheetPanel>
        </KeyboardAvoidingView>
    </Modal>
}

/**
 * One line of a sheet menu.
 * @param {{ icon?: Function, tone?: string, note?: string, selected?: boolean, on_press: Function }} props - note = quiet text at the end (why it can't, where it is)
 */
export function SheetItem( { icon: Icon, tone = `fg`, icon_tone = `muted`, note, note_tone = `muted`, indent = 0, selected, disabled, on_press, children } ) {
    const c = use_theme()
    const styles = use_styles()
    return <Pressable onPress={ on_press } accessibilityRole="button" accessibilityState={ { selected: !!selected, disabled: !!disabled } }
        style={ ( { pressed } ) => [ styles.item, { paddingLeft: 12 + indent * 16 }, ( pressed || selected ) && styles.pressed ] }
    >
        { Icon && <Icon size={ 18 } strokeWidth={ 1.5 } color={ c[ tone === `fg` ? icon_tone : tone ] } /> }
        <T tone={ disabled ? `faint` : tone } style={ { flexShrink: note ? 0 : 1 } }>{ children }</T>
        { note && <T tone={ note_tone } size={ 13 } style={ { marginLeft: `auto`, flexShrink: 1, textAlign: `right` } }>{ note }</T> }
    </Pressable>
}

export const SheetRule = () => <View style={ use_styles().rule } />
