import { useRef, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { AlarmClock, CalendarDays, Check, Flag, Hash, Tag, X } from 'lucide-react-native'
import { add_days, start_of_week } from '@dolist/core'
import { long_date, PRIORITIES, read_when, split_names, when_text } from '@dolist/app'
import Button from '../atoms/Button'
import Input from '../atoms/Input'
import Sheet, { SheetItem, SheetRule } from '../atoms/Sheet'
import T from '../atoms/T'
import { use_date_picker } from '../../hooks/use_date_picker'
import { themed, use_theme } from '../../modules/theme'

const use_styles = themed( c => ( {
    field: { gap: 1 },
    value: { flexDirection: `row`, alignItems: `center`, gap: 8, minHeight: 44, borderRadius: c.radius_sm, paddingHorizontal: 8, marginHorizontal: -8 },
    pressed: { backgroundColor: c.line_soft },
    picks: { flexDirection: `row`, flexWrap: `wrap`, gap: 8, marginTop: 10 },
    chips: { flexDirection: `row`, flexWrap: `wrap`, alignItems: `center`, gap: 7 },
    chip: { flexDirection: `row`, alignItems: `center`, gap: 2, height: 34, paddingLeft: 12, borderRadius: 999, backgroundColor: c.surface, borderWidth: 1, borderColor: c.line },
    remove: { height: 34, width: 34, alignItems: `center`, justifyContent: `center` },
    known: { height: 34, paddingHorizontal: 12, justifyContent: `center`, borderRadius: 999, backgroundColor: c.accent_tint },
} ) )

export const FieldLabel = ( { children } ) => <T tone="muted" size={ 13 } weight={ 600 }>{ children }</T>

// Label above, value below: the value is a quiet button that opens its editor
const Field = ( { label, value, empty, icon: Icon, tone = `muted`, on_press } ) => {
    const c = use_theme()
    const styles = use_styles()
    return <View style={ styles.field }>
        <FieldLabel>{ label }</FieldLabel>
        <Pressable onPress={ on_press } accessibilityRole="button" accessibilityLabel={ `${ label }: ${ value || empty }` } style={ ( { pressed } ) => [ styles.value, pressed && styles.pressed ] }>
            <Icon size={ 17 } strokeWidth={ 1.5 } color={ c[ value ? tone : `faint` ] } />
            <T tone={ !value ? `faint` : tone === `muted` ? `fg` : tone } size={ 15 } style={ { flexShrink: 1 } }>{ value || empty }</T>
        </Pressable>
    </View>
}

/**
 * Scheduled or deadline: opens a sheet to type it ("tom at 5") with a live reading, quick picks and the system calendar.
 * A typed date keeps the existing time unless a time was typed.
 * @param {object} props
 * @param {boolean} [props.deadline] - read "fri at 5" as a deadline (by …)
 * @param {Function} props.on_save - ( { date, time } ), null values clear
 */
export function DateField( { label, empty, deadline, date, time, today, on_save } ) {

    const styles = use_styles()
    const [ open, set_open ] = useState( false )
    const [ text, set_text ] = useState( `` )
    const reading = read_when( text, { deadline, today, date } )
    const close = () => {
        set_open( false )
        set_text( `` )
    }
    const apply = ( next_date, next_time = time ) => {
        on_save( { date: next_date, time: next_date ? next_time ?? null : null } )
        close()
    }
    const apply_reading = () => reading && apply( reading.date, reading.time )
    const [ pick_date, picker ] = use_date_picker( apply )
    const picks = [ [ `Today`, today ], [ `Tomorrow`, add_days( today, 1 ) ], [ `Next week`, add_days( start_of_week( today ), 7 ) ] ]

    return <>
        <Field label={ label } value={ when_text( date, time, today ) } empty={ empty } icon={ deadline ? AlarmClock : CalendarDays } on_press={ () => set_open( true ) } />
        { open && <Sheet label={ label } title={ label } on_close={ close }>
            <Input value={ text } label={ `${ label } in words` } placeholder={ deadline ? `fri at 5, 15 jan, next month` : `tom at 5, fri, in 3 days` } autoCapitalize="none" autoCorrect={ false }
                returnKeyType="done" submitBehavior="submit" onChangeText={ set_text } onSubmitEditing={ apply_reading }
            />
            { !!text && ( reading
                ? <SheetItem icon={ Check } tone="accent_strong" on_press={ apply_reading }>Set { long_date( reading.date ) }{ reading.time ?? time ? ` · ${ reading.time ?? time }` : `` }</SheetItem>
                : <T tone="faint" size={ 14 } style={ { padding: 12 } }>Not understood yet</T> ) }
            <View style={ styles.picks }>
                { picks.map( ( [ name, iso ] ) => <Button key={ name } onPress={ () => apply( iso ) }>{ name }</Button> ) }
                <Button icon={ CalendarDays } onPress={ () => pick_date( date ) }>Pick date</Button>
            </View>
            { ( date || time ) && <SheetRule /> }
            { time && <SheetItem icon={ X } on_press={ () => apply( date, null ) }>Remove time</SheetItem> }
            { ( date || time ) && <SheetItem icon={ X } on_press={ () => apply( null ) }>Clear { label.toLowerCase() }</SheetItem> }
            { picker }
        </Sheet> }
    </>
}

export function PriorityField( { priority, on_save } ) {

    const [ open, set_open ] = useState( false )
    const name = PRIORITIES.find( ( [ value ] ) => value === priority )?.[ 1 ]
    const pick = value => {
        on_save( value )
        set_open( false )
    }

    return <>
        <Field label="Priority" value={ name && `!${ priority } ${ name }` } empty="Add priority" icon={ Flag } tone={ name ? `p${ priority }` : `muted` } on_press={ () => set_open( true ) } />
        { open && <Sheet label="Priority" title="Priority" on_close={ () => set_open( false ) }>
            { PRIORITIES.map( ( [ value, label ] ) => <SheetItem key={ value } icon={ Flag } icon_tone={ `p${ value }` } selected={ value === priority } on_press={ () => pick( value ) }>!{ value } { label }</SheetItem> ) }
            <SheetRule />
            <SheetItem selected={ !priority } on_press={ () => pick( null ) }>No priority</SheetItem>
        </Sheet> }
    </>
}

/**
 * Projects as a menu, with a search once there are enough to need one.
 * @param {object} props
 * @param {object[]} props.tree - project_tree rows ( id, name, depth, path )
 * @param {string} props.none - the "nothing" option
 * @param {( id: string|null ) => void} props.on_pick
 */
export function ProjectSheet( { label, project_id, tree, none, on_pick, on_close } ) {

    const [ filter, set_filter ] = useState( `` )
    const words = filter.trim().toLowerCase()
    const shown = words ? tree.filter( ( { name } ) => name.toLowerCase().includes( words ) ) : tree

    return <Sheet label={ label } title={ label } on_close={ on_close }>
        { tree.length > 6 && <Input value={ filter } label="Find project" placeholder="Find project" autoCorrect={ false } returnKeyType="done" onChangeText={ set_filter } style={ { marginBottom: 6 } }
            onSubmitEditing={ () => words && shown[ 0 ] && on_pick( shown[ 0 ].id ) }
        /> }
        { shown.map( project => <SheetItem key={ project.id } icon={ Hash } indent={ words ? 0 : project.depth } selected={ project.id === project_id } on_press={ () => on_pick( project.id ) }
            note={ words && project.depth > 0 ? `in ${ project.path.split( `/` ).slice( 0, -1 ).join( `/` ) }` : undefined }
        >{ project.name }</SheetItem> ) }
        { !words && <>
            <SheetRule />
            <SheetItem selected={ !project_id } on_press={ () => on_pick( null ) }>{ none }</SheetItem>
        </> }
    </Sheet>
}

export function ProjectField( { project_id, tree, on_save } ) {

    const [ open, set_open ] = useState( false )
    const current = tree.find( project => project.id === project_id )

    return <>
        <Field label="Project" value={ current?.name } empty="Add project" icon={ Hash } on_press={ () => set_open( true ) } />
        { open && <ProjectSheet label="Project" project_id={ project_id } tree={ tree } none="No project" on_close={ () => set_open( false ) } on_pick={ id => {
            on_save( id )
            set_open( false )
        } }
        /> }
    </>
}

/**
 * Label chips: × removes, typing adds (Done or comma), known names show from the moment you're in the field. The text still being typed is
 * the caller's, so closing the task can commit it.
 */
export function LabelsField( { labels, known, text, set_text, on_save } ) {

    const c = use_theme()
    const styles = use_styles()
    const add = ( words = text, rest = `` ) => {
        const names = split_names( words )
        if( names.length ) on_save( [ ...new Set( [ ...labels, ...names ] ) ] )
        set_text( rest )
    }

    // As it is: a known name may hold a comma, which typing would split
    const pick = name => {
        on_save( [ ...labels, name ] )
        set_text( `` )
    }

    const change = value => {
        if( !value.includes( `,` ) ) return set_text( value )
        const cut = value.lastIndexOf( `,` )
        add( value.slice( 0, cut ), value.slice( cut + 1 ).trimStart() )
    }

    const input = useRef( null )
    const [ focused, set_focused ] = useState( false )
    const typed = text.trim().replace( /^@/, `` ).toLowerCase()
    const matches = focused || typed ? known.filter( name => !labels.includes( name ) && name.toLowerCase().includes( typed ) ) : []

    // Names that start with it first
    const starts = name => name.toLowerCase().startsWith( typed )
    matches.sort( ( a, b ) => starts( b ) - starts( a ) )

    return <View style={ styles.field }>
        <FieldLabel>Labels</FieldLabel>
        <View style={ [ styles.chips, { minHeight: 44 } ] }>
            { !labels.length && !text && <Tag size={ 17 } strokeWidth={ 1.5 } color={ c.faint } /> }
            { labels.map( name => <View key={ name } style={ styles.chip }>
                <T size={ 15 }>{ name }</T>
                <Pressable style={ styles.remove } hitSlop={ 6 } accessibilityRole="button" accessibilityLabel={ `Remove label ${ name }` } onPress={ () => on_save( labels.filter( other => other !== name ) ) }><X size={ 15 } strokeWidth={ 1.5 } color={ c.muted } /></Pressable>
            </View> ) }
            <Input ref={ input } value={ text } label="Add label" placeholder={ labels.length ? `Add` : `Add labels` } autoCapitalize="none" returnKeyType="done" submitBehavior="submit"
                onChangeText={ change } onSubmitEditing={ () => text.trim() ? add() : input.current?.blur() } onFocus={ () => set_focused( true ) } onBlur={ () => {
                    set_focused( false )
                    add()
                } }
                style={ { flexGrow: 1, minWidth: 90, minHeight: 44, borderWidth: 0, backgroundColor: `transparent`, paddingHorizontal: 2, fontSize: 15 } }
            />
        </View>
        { matches.length > 0 && <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={ { maxHeight: 132 } } contentContainerStyle={ styles.chips }>
            { matches.map( name => <Pressable key={ name } style={ styles.known } accessibilityRole="button" accessibilityLabel={ `Add label ${ name }` } onPress={ () => pick( name ) }><T tone="accent_strong" size={ 15 }>{ name }</T></Pressable> ) }
        </ScrollView> }
    </View>
}
