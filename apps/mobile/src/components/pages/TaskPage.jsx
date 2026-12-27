import { useEffect, useMemo, useRef, useState } from 'react'
import { AppState, Clipboard, Share, TextInput, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Copy, CornerLeftUp, Ellipsis, Link, ListTodo, Plus, Share2, Trash2, X } from 'lucide-react-native'
import { is_recurring, parse_quick_add, plain_text } from '@dolist/core'
import { add_task, delete_task, get_task, restore_task, set_labels, update_task } from '@dolist/store'
import { use_labels, use_projects, use_store, use_tasks } from '@dolist/store/react'
import { duplicate_fields, project_tree, read_recur, read_title, recur_text, split_names } from '@dolist/app'
import FormScroll from '../atoms/FormScroll'
import Check from '../atoms/Check'
import EmptyState from '../atoms/EmptyState'
import IconButton from '../atoms/IconButton'
import Input from '../atoms/Input'
import Sheet, { SheetItem, SheetRule } from '../atoms/Sheet'
import ShorthandField from '../atoms/ShorthandField'
import T from '../atoms/T'
import { DateField, FieldLabel, LabelsField, PriorityField, ProjectField } from '../molecules/DetailFields'
import Page, { BODY } from '../molecules/Page'
import TaskCard from '../molecules/TaskCard'
import { use_field } from '../../hooks/use_field'
import { use_task_actions } from '../../hooks/use_task_actions'
import { flush } from '../../modules/dolist'
import { read_draft, write_draft } from '../../modules/drafts'
import { ORIGIN } from '../../modules/session'
import { themed, use_theme } from '../../modules/theme'
import { toast } from '../../modules/toast'

const use_styles = themed( c => ( {
    tools: { flexDirection: `row`, justifyContent: `flex-end`, gap: 4, paddingTop: 8 },
    parent: { flexDirection: `row`, alignItems: `center`, gap: 5, minHeight: 32 },
    head: { flexDirection: `row`, alignItems: `flex-start`, gap: 12 },
    notes: { minHeight: 64, paddingVertical: 8, paddingHorizontal: 0, marginLeft: 32, color: c.fg, fontFamily: `Nunito-Regular`, fontSize: 16, lineHeight: 23, textAlignVertical: `top` },
    fields: { marginTop: 10, padding: 14, borderRadius: c.radius, backgroundColor: c.sunk, gap: 10 },
    pair: { flexDirection: `row`, gap: 14 },
    half: { flex: 1 },
    subs: { gap: 7, marginTop: 20 },
    add: { flexDirection: `row`, alignItems: `center`, gap: 11, paddingLeft: 12 },
} ) )

/**
 * Every field of one task, edited in place, saved per field on change or blur. Closing commits what's still being
 * typed.
 */
const TaskDetail = ( { task, from_id } ) => {

    const c = use_theme()
    const styles = use_styles()
    const router = useRouter()
    const store = use_store()
    const projects = use_projects()
    const tree = useMemo( () => project_tree( projects ), [ projects ] )
    const labels = use_labels()
    const label_names = useMemo( () => labels.map( ( { name } ) => name ), [ labels ] )
    const all_tasks = use_tasks()
    const { today, on_complete, on_open } = use_task_actions()

    const stored_recur = recur_text( task.recur )
    const [ title, set_title, title_dirty, settle_title ] = use_field( task.title )
    const [ notes, set_notes, notes_dirty, settle_notes ] = use_field( task.notes || `` )
    const [ recur_input, set_recur_input, recur_dirty, settle_recur ] = use_field( stored_recur )
    const [ label_input, set_label_input ] = useState( `` )
    const [ sub_text, set_sub_state ] = useState( () => read_draft( `sub-${ task.id }` ) )
    const set_sub_text = text => {
        set_sub_state( text )
        write_draft( `sub-${ task.id }`, text )
    }
    const [ menu, set_menu ] = useState( false )

    const subtasks = all_tasks.filter( ( { parent_id } ) => parent_id === task.id )
    const parent = task.parent_id && all_tasks.find( ( { id } ) => id === task.parent_id )
    const save = patch => update_task( store, task.id, patch )
    const close = () => router.canGoBack() ? router.back() : router.replace( `/horizons` )

    // Opened from a subtask: its row scrolls into view and glows for a moment, once
    const from_row = useRef( null )
    const [ flash_id, set_flash_id ] = useState( from_id )
    useEffect( () => {
        const timer = setTimeout( () => set_flash_id( null ), 2400 )
        return () => clearTimeout( timer )
    }, [] )

    // Shorthand in an edited title is highlighted while typing, then applied and stripped on save
    const title_ctx = useMemo( () => ( { today, projects, labels: label_names } ), [ today, projects, label_names ] )
    const title_highlights = useMemo( () => title_dirty ? read_title( task, title, title_ctx ).highlights : [], [ task, title, title_dirty, title_ctx ] )

    // Each committer writes only what was edited here
    const save_title = () => {
        if( !title_dirty || !title.trim() ) return
        const { patch } = read_title( task, title, title_ctx )
        save( patch )
        settle_title( patch.title )
    }
    const save_notes = () => {
        if( !notes_dirty ) return
        save( { notes } )
        settle_notes( notes )
    }
    // Only re-read Repeats when its text changed, so passing through the field never shifts the schedule
    const save_recur = () => {
        if( !recur_dirty ) return
        if( recur_input.trim() === stored_recur.trim() ) return settle_recur( stored_recur )
        const recur = read_recur( recur_input, task, today )
        save( { recur } )
        settle_recur( recur_text( recur ) )
    }
    const save_labels = names => set_labels( store, task.id, names )
    const save_label_input = () => {
        const names = split_names( label_input )
        if( !names.length ) return
        save_labels( [ ...new Set( [ ...task.labels || [], ...names ] ) ] )
        set_label_input( `` )
    }

    // Closing, or leaving the app, commits text still being typed: Android may kill it any moment after that
    const commit = useRef( null )
    const add_sub_ref = useRef( null )
    commit.current = () => {
        if( store.getCell( `tasks`, task.id, `deleted_at` ) ) return
        save_title()
        save_notes()
        save_label_input()
        save_recur()
    }
    useEffect( () => {
        const app = AppState.addEventListener( `change`, state => {
            if( state !== `background` ) return
            commit.current()
            flush().catch( () => {} ) // failures surface through the save-error toast
        } )
        return () => {
            app.remove()
            commit.current()
            add_sub_ref.current()
        }
    }, [] )
    const add_sub = () => {
        if( !sub_text.trim() ) return
        const { task: parsed } = parse_quick_add( sub_text, { today, labels: label_names } )
        add_task( store, { ...parsed, title: parsed.title || sub_text.trim(), parent_id: task.id, project_id: task.project_id ?? null } )
        set_sub_state( `` )
        add_sub_ref.current = () => {} // closing before the redraw must not add it again

        // The saved draft goes only once the subtask is on disk, like quick add's
        const draft = `sub-${ task.id }`
        flush().then( () => read_draft( draft ) === sub_text && write_draft( draft, `` ), () => {} )
    }

    // Typed but not sent when the page closes: still a subtask, unless its task was just deleted
    add_sub_ref.current = () => !store.getCell( `tasks`, task.id, `deleted_at` ) && add_sub()

    // A repeat stays open, on its next date
    const complete = () => {
        on_complete( task )
        if( !is_recurring( task ) && !task.completed_at ) close()
    }

    const link = `${ ORIGIN }/triage?task=${ encodeURIComponent( task.id ) }`
    const run = action => () => {
        set_menu( false )
        action()
    }

    // Every stored field of the latest saved state, minus identity, stamps and import id; then open the copy
    const duplicate = () => {
        commit.current()
        const fields = duplicate_fields( get_task( store, task.id ) ?? task )
        const id = add_task( store, fields )
        router.replace( { pathname: `/task/[id]`, params: { id } } )
        flush().then( () => toast( `Duplicated “${ plain_text( fields.title ) }”` ), () => {} )
    }

    const copy_link = () => {
        Clipboard.setString( link )
        toast( `Link copied` )
    }
    const share_link = () => Share.share( { message: link } ).catch( () => toast( `Couldn’t share the link` ) )

    const remove = async () => {
        delete_task( store, task.id )
        close()
        const saved = await flush().then( () => true, () => false )
        if( saved ) toast( `Deleted “${ plain_text( task.title ) }”`, { undo: () => restore_task( store, task.id ) } )
    }

    return <FormScroll show={ from_row } contentContainerStyle={ BODY } keyboardDismissMode="interactive">

        <View style={ styles.tools }>
            <IconButton icon={ Ellipsis } label="More actions" size={ 22 } onPress={ () => set_menu( true ) } />
            <IconButton icon={ X } label="Close" size={ 22 } onPress={ close } />
        </View>

        { parent && <T tone="muted" size={ 14 } accessibilityRole="button" onPress={ () => on_open( parent, { from: task.id } ) } style={ { paddingVertical: 8 } }>
            <CornerLeftUp size={ 13 } color={ c.muted } /> Part of { plain_text( parent.title ) }
        </T> }

        <View style={ styles.head }>
            <Check priority={ task.priority } done={ !!task.completed_at } label={ `${ task.completed_at ? `Reopen` : `Complete` } ${ plain_text( task.title ) }` } on_press={ complete } style={ { marginTop: 13 } } />
            <ShorthandField value={ title } spans={ title_highlights } label="Title" multiline submitBehavior="blurAndSubmit" returnKeyType="done" onChangeText={ set_title } onBlur={ save_title }
                style={ { fontFamily: `Montserrat-Medium`, fontSize: 20, lineHeight: 28 } }
            />
        </View>

        <TextInput value={ notes } placeholder="Add notes…" accessibilityLabel="Notes" placeholderTextColor={ c.faint } selectionColor={ c.accent } cursorColor={ c.accent_strong } multiline scrollEnabled={ false }
            onChangeText={ set_notes } onBlur={ save_notes } style={ styles.notes }
        />

        <View style={ styles.fields }>
            <View style={ styles.pair }>
                <View style={ styles.half }><DateField label="Scheduled" empty="Add date" date={ task.scheduled } time={ task.time } today={ today } on_save={ ( { date, time } ) => save( { scheduled: date, time } ) } /></View>
                <View style={ styles.half }><DateField label="Deadline" empty="Add deadline" deadline date={ task.deadline } time={ task.deadline_time } today={ today } on_save={ ( { date, time } ) => save( { deadline: date, deadline_time: time } ) } /></View>
            </View>
            <View style={ styles.pair }>
                <View style={ styles.half }><PriorityField priority={ task.priority } on_save={ priority => save( { priority } ) } /></View>
                <View style={ styles.half }><ProjectField project_id={ task.project_id } tree={ tree } on_save={ project_id => save( { project_id } ) } /></View>
            </View>
            <LabelsField labels={ task.labels || [] } known={ label_names } text={ label_input } set_text={ set_label_input } on_save={ save_labels } />
            <View>
                <FieldLabel>Repeats</FieldLabel>
                <Input value={ recur_input } label="Repeats" placeholder="Doesn’t repeat" autoCapitalize="none" autoCorrect={ false } returnKeyType="done" onChangeText={ set_recur_input } onBlur={ save_recur }
                    style={ { borderWidth: 0, backgroundColor: `transparent`, paddingHorizontal: 0, fontSize: 15 } }
                />
                { task.recur?.unparsed && <T tone="bad" size={ 14 }>Not understood, kept as written</T> }
            </View>
        </View>

        <View style={ styles.subs }>
            <FieldLabel>Subtasks</FieldLabel>
            { subtasks.map( sub => <View key={ sub.id } ref={ sub.id === from_id ? from_row : undefined } collapsable={ false }>
                <TaskCard task={ sub } today={ today } on_complete={ on_complete } on_open={ on_open } flash={ sub.id === flash_id } />
            </View> ) }
            <View style={ styles.add }>
                <Plus size={ 18 } strokeWidth={ 1.5 } color={ c.faint } />
                <Input value={ sub_text } label="Add subtask" placeholder="Add subtask" returnKeyType="done" submitBehavior="submit" onChangeText={ set_sub_text } onSubmitEditing={ add_sub }
                    style={ { flex: 1, borderWidth: 0, backgroundColor: `transparent`, paddingHorizontal: 0 } }
                />
            </View>
        </View>

        { menu && <Sheet label="Task actions" on_close={ () => set_menu( false ) }>
            <SheetItem icon={ Copy } on_press={ run( duplicate ) }>Duplicate</SheetItem>
            <SheetItem icon={ Link } on_press={ run( copy_link ) }>Copy link</SheetItem>
            <SheetItem icon={ Share2 } on_press={ run( share_link ) }>Share link</SheetItem>
            <SheetRule />
            <SheetItem icon={ Trash2 } tone="bad" on_press={ run( remove ) }>Delete task</SheetItem>
        </Sheet> }
    </FormScroll>
}

/**
 * One task on its own screen (/task/<id>, also what a shared task link opens).
 */
export default function TaskPage() {

    const { id, from } = useLocalSearchParams()
    const router = useRouter()
    const tasks = use_tasks( { include_completed: true } )
    const task = tasks.find( row => row.id === id )

    return <Page tabs={ false }>
        { task ? <TaskDetail key={ task.id } task={ task } from_id={ from } /> : <View style={ BODY }>
            <View style={ { alignItems: `flex-end`, paddingVertical: 8 } }><IconButton icon={ X } label="Close" size={ 22 } onPress={ () => router.canGoBack() ? router.back() : router.replace( `/horizons` ) } /></View>
            <EmptyState icon={ ListTodo } title="Task not found">It may have been deleted, or it hasn't synced to this device yet.</EmptyState>
        </View> }
    </Page>
}
