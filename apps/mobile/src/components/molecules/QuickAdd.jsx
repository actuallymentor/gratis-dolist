import { useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, Platform, Pressable, ScrollView, View } from 'react-native'
import { CalendarDays, Clock, Flag, Hash, Plus, Repeat, Send, Tag, TriangleAlert } from 'lucide-react-native'
import { plain_text } from '@dolist/core'
import { add_quick, chip_text, parse_quick, unknown_of } from '@dolist/app'
import { use_labels, use_projects, use_store } from '@dolist/store/react'
import Chip from '../atoms/Chip'
import IconButton from '../atoms/IconButton'
import ShorthandField from '../atoms/ShorthandField'
import T from '../atoms/T'
import { use_date_picker } from '../../hooks/use_date_picker'
import { use_today } from '../../hooks/use_today'
import { flush } from '../../modules/dolist'
import { read_draft, write_draft } from '../../modules/drafts'
import { themed, use_theme } from '../../modules/theme'
import { toast } from '../../modules/toast'

const ICONS = { date: CalendarDays, deadline: Flag, time: Clock, recur: Repeat, project: Hash, label: Tag, priority: Flag }

// Tokens a phone keyboard hides, each with its spoken name
const KEYS = [ [ `#`, `Project` ], [ `@`, `Label` ], [ `!`, `Priority` ], [ `by `, `Deadline` ] ]

const use_styles = themed( c => ( {
    box: { borderWidth: 1, borderColor: c.line, borderRadius: c.radius, backgroundColor: c.surface, paddingLeft: 12, paddingRight: 6, paddingVertical: 5 },
    focused: { borderColor: c.accent },
    line: { flexDirection: `row`, alignItems: `center`, gap: 9 },
    keys: { gap: 7, paddingVertical: 6 },
    key: { minWidth: 48, height: 42, paddingHorizontal: 12, borderRadius: 999, alignItems: `center`, justifyContent: `center`, backgroundColor: c.sunk },
    chips: { flexDirection: `row`, flexWrap: `wrap`, alignItems: `center`, gap: 6, paddingTop: 2, paddingBottom: 6 },
} ) )

/**
 * The one capture line: live highlights, chips for what the grammar understood, and the keys a phone keyboard hides.
 * The draft survives the app being killed.
 * Unknown #project / @label are never created silently: Done once shows the offer, Done again creates.
 * @param {object} props
 * @param {object} [props.defaults] - project_id / scheduled for tasks added here
 * @param {boolean} [props.autofocus]
 * @param {boolean} [props.takes_over] - looks focused from the start: a native field over this one does the typing (widget)
 * @param {Function} [props.on_added] - called with the task's title once it's on disk
 * @param {Function} [props.on_submit] - called as soon as the task is handed to the store (closes the sheet)
 * @param {string} [props.draft] - draft slot; separate capture surfaces keep separate drafts
 * @param {Function} [props.on_failed] - called with what to say when it couldn't be saved
 */
export default function QuickAdd( { defaults = {}, placeholder = `Add a task… try "Call mum tom at 5 #home"`, autofocus, takes_over = false, on_added, on_submit, draft = `quick-add`, on_failed = toast.error } ) {

    const c = use_theme()
    const styles = use_styles()
    const store = use_store()
    const projects = use_projects()
    const labels = use_labels()
    const today = use_today()

    const input = useRef( null )
    const caret = useRef( null )
    const [ text, set_text ] = useState( () => read_draft( draft ) )
    const [ confirming, set_confirming ] = useState( false )
    const [ focused, set_focused ] = useState( takes_over )

    // A moment after appearing: Android ignores a request for the keyboard while the window, sheet or splash screen is
    // still in the way. So ask again when it didn't come (a field that already has focus must lose it first)
    useEffect( () => {
        if( !autofocus ) return
        const ask = () => {
            if( Keyboard.isVisible() ) return
            input.current?.blur()
            input.current?.focus()
        }
        const timers = [ 350, 1000 ].map( delay => setTimeout( ask, delay ) )
        return () => timers.forEach( clearTimeout )
    }, [ autofocus ] )

    const parsed = useMemo( () => parse_quick( text, { today, projects, labels } ), [ text, today, projects, labels ] )
    const unknown = unknown_of( parsed )
    const chips = parsed.spans.filter( ( { type } ) => type !== `literal` )
    const change = value => {
        set_text( value )
        set_confirming( false )
        write_draft( draft, value )
    }

    const submit = () => {

        if( !parsed.task.title.trim() ) return
        if( unknown.length && !confirming ) return set_confirming( true )

        // The second Done creates the unknown names too
        const submitted = text
        const task = add_quick( store, text, { today, projects, labels }, defaults )
        set_text( `` )
        set_confirming( false )
        on_submit?.( task )

        // The saved draft goes only once the task is on disk, so a kill in between loses nothing
        flush()
            .then( () => {
                if( read_draft( draft ) === submitted ) write_draft( draft, `` )
                on_added?.( task.title )
            } )
            .catch( () => on_failed( `Couldn't save “${ plain_text( task.title ) }”.${ read_draft( draft ) === submitted ? ` Your text is kept as a draft.` : `` }` ) )
    }

    // Keys and the calendar insert at the caret, spaced off the word before it
    const after_insert = useRef( null )
    const insert = token => {
        const { start, end } = caret.current ?? { start: text.length, end: text.length }
        const before = text.slice( 0, start )
        const spaced = `${ before && !before.endsWith( ` ` ) ? ` ` : `` }${ token }`
        after_insert.current = start + spaced.length

        // Android keeps the cursor behind the inserted text by itself, but only a cursor, not a selection
        if( Platform.OS === `android` && start !== end ) input.current?.setSelection?.( end, end )
        change( `${ before }${ spaced }${ text.slice( end ) }` )
    }
    useEffect( () => {
        if( after_insert.current === null ) return
        const position = after_insert.current
        after_insert.current = null
        input.current?.focus()

        // Not on Android: it would move before the text is in
        if( Platform.OS !== `android` ) input.current?.setSelection?.( position, position )
    }, [ text ] )

    const [ pick_date, picker ] = use_date_picker( iso => insert( `${ iso } ` ) )

    return <View style={ [ styles.box, focused && styles.focused ] }>
        <View style={ styles.line }>
            <Plus size={ 19 } strokeWidth={ 1.5 } color={ c.faint } />
            <ShorthandField ref={ input } value={ text } spans={ parsed.spans } placeholder={ placeholder } label="New task"
                returnKeyType="done" submitBehavior="submit" onChangeText={ change } onSubmitEditing={ submit }
                onSelectionChange={ ( { nativeEvent: { selection } } ) => {
                    caret.current = selection
                } }
                onFocus={ () => set_focused( true ) } onBlur={ () => set_focused( false ) }
            />
            { !!text.trim() && <IconButton icon={ Send } label="Add task" tone="accent_strong" onPress={ submit } /> }
        </View>

        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={ false } contentContainerStyle={ styles.keys }>
            { KEYS.map( ( [ token, label ] ) => <Pressable key={ token } style={ styles.key } onPress={ () => insert( token ) } accessibilityRole="button" accessibilityLabel={ label }><T weight={ 500 }>{ token.trim() }</T></Pressable> ) }
            <Pressable style={ styles.key } onPress={ () => pick_date() } accessibilityRole="button" accessibilityLabel="Date"><CalendarDays size={ 19 } strokeWidth={ 1.5 } color={ c.fg } /></Pressable>
        </ScrollView>

        { chips.length > 0 && <View style={ styles.chips } accessibilityLiveRegion="polite" accessibilityLabel="Understood">
            { chips.map( ( span, index ) => <Chip key={ index } icon={ span.unknown ? Plus : ICONS[ span.type ] || Tag } unknown={ span.unknown } conflict={ span.conflict }
                tone={ span.type === `deadline` ? `bad` : span.type === `priority` ? `p${ span.value }` : undefined }
            >{ span.unknown ? `New ` : `` }{ chip_text( span, today ) }</Chip> ) }
        </View> }
        { confirming && <View style={ [ styles.chips, { flexWrap: `nowrap`, alignItems: `center` } ] }>
            <TriangleAlert size={ 14 } color={ c.muted } />
            <T tone="muted" size={ 14 } style={ { flexShrink: 1 } }>Done again to create { unknown.map( span => chip_text( span, today ) ).join( `, ` ) }</T>
        </View> }
        { picker }
    </View>
}
