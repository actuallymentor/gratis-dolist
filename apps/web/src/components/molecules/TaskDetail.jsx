import { useEffect, useId, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { CornerLeftUp, Plus, X } from 'lucide-react'
import { is_recurring, parse_quick_add, plain_text } from '@dolist/core'
import { add_task, delete_task, get_task, restore_task, set_labels, update_task } from '@dolist/store'
import { use_labels, use_projects, use_store, use_tasks } from '@dolist/store/react'
import toast from 'react-hot-toast'
import TaskCard from './TaskCard'
import Modal from '../atoms/Modal'
import ShorthandField from '../atoms/ShorthandField'
import Check from '../atoms/Check'
import { ActionsMenu, DateField, FieldBox, LabelsField, PriorityField, ProjectField, ToolButton } from './DetailFields'
import { use_today } from '../../hooks/use_today'
import { use_task_actions } from '../../hooks/use_task_actions'
import { use_app_store } from '../../stores/app'
import { flush } from '../../modules/dolist'
import { project_tree } from '../../modules/selectors'

/* Sheet + sidebar: writing on the left (title, notes, subtasks), properties on a tinted panel at the right.
   Phones: one column in the bottom sheet, properties fold under the notes, subtasks last */
const Panel = styled( Modal )`
    display: grid; padding: 0; align-content: start;
    grid-template-columns: minmax( 0, 1fr ) 15.5rem;
    grid-template-rows: auto auto 1fr;
    grid-template-areas: "head tools" "notes side" "subs side";

    > header { grid-area: head; display: flex; flex-wrap: wrap; align-items: flex-start; gap: .75rem; padding: 1.4rem 1rem 0 1.5rem }
    > header .title { flex: 1 }

    /* A subtask names its parent above the title; it opens the parent with this subtask highlighted */
    > header .parent-row { flex-basis: 100%; margin: -.6rem 0 -.35rem }
    > header .parent {
        all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: .3rem;
        padding: .3rem .35rem; margin-left: -.35rem; border-radius: var(--radius-sm); font-size: .82rem; color: var(--muted); overflow-wrap: anywhere;
        &:hover { color: var(--fg); text-decoration: underline }
        &:focus-visible { color: var(--fg); box-shadow: 0 0 0 3px var(--accent-tint), 0 0 0 1px var(--accent) }
    }
    > header > button[role="checkbox"] { margin-top: .55rem }
    > header .title { font: 500 1.25rem/1.4 var(--font-head) }
    > header .title:has( input:focus-visible ) { box-shadow: 0 2px 0 -1px var(--accent) }

    .tools { grid-area: tools; display: flex; justify-content: flex-end; padding: .5rem .5rem 0; background: var(--sunk) }

    /* Notes read as text until focused */
    textarea.notes {
        grid-area: notes; display: block; width: auto; margin: .35rem 1.5rem 0 calc( 1.5rem + 18px + .75rem - .5rem );
        font: inherit; color: var(--fg); border: 0; border-radius: var(--radius-sm); background: none;
        padding: .4rem .5rem; min-height: 4.5rem; field-sizing: content; resize: none;
        transition: background 160ms var(--ease);
        &::placeholder { color: var(--faint) }
        &:hover { background: var(--page) }
        &:focus-visible { background: var(--page) }
    }

    aside { grid-area: side; display: grid; gap: .85rem; align-content: start; padding: .1rem 1.25rem 1.5rem; background: var(--sunk) }
    aside .repeat input {
        all: unset; box-sizing: border-box; width: calc( 100% + 1rem ); min-height: 36px; padding: 0 .5rem; margin: 0 -.5rem; border-radius: var(--radius-sm); font-size: .94rem;
        &::placeholder { color: var(--faint) }
        &:hover { background: color-mix( in srgb, var(--fg) 5%, transparent ) }
        &:focus-visible { background: var(--surface); box-shadow: 0 0 0 5px var(--accent-tint), 0 0 0 1px var(--accent) }
    }
    .unparsed { color: var(--bad); font-size: .82rem }

    .subs { grid-area: subs; display: grid; gap: .35rem; align-content: start; padding: 1.25rem 1.5rem 1.5rem }
    .subs h3 { font: 600 .78rem var(--font-body); color: var(--muted); display: flex; justify-content: space-between; margin-bottom: .15rem }
    /* Came here from a subtask (?from=): that row glows for a moment */
    .subs [data-flash] > article { animation: flash 2.2s var(--ease) }
    @media ( prefers-reduced-motion: reduce ) { .subs [data-flash] > article { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-tint) } }
    @keyframes flash {
        0%, 60% { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-tint); background: color-mix( in srgb, var(--accent) 12%, var(--surface) ) }
        100% { border-color: var(--line-soft); box-shadow: none; background: var(--surface) }
    }
    .subs form { display: flex; align-items: center; gap: .6rem; color: var(--faint); padding-left: .1rem }
    .subs form input { all: unset; flex: 1; min-height: 40px; color: var(--fg) }
    .subs form input::placeholder { color: var(--faint) }

    @media ( max-width: 720px ) {
        grid-template-columns: minmax( 0, 1fr ) auto;
        grid-template-rows: auto;
        grid-template-areas: "head tools" "notes notes" "side side" "subs subs";
        > header { padding: 1.1rem 0 0 1.25rem }
        .tools { background: none; padding: .5rem .5rem 0 0 }
        textarea.notes { margin: .25rem 1.25rem 0 calc( 1.25rem + 18px + .75rem - .5rem ); min-height: 3rem }
        aside { margin: .75rem 1rem 0; padding: .75rem 1rem 1rem; border-radius: var(--radius); grid-template-columns: repeat( auto-fill, minmax( 9rem, 1fr ) ); gap: .5rem 1rem }
        aside > .wide { grid-column: 1 / -1 }
        .subs { padding: 1rem 1.25rem 1.25rem }
    }
`

// Identity, stamps, import id and derived view fields: a duplicate starts fresh on these
const NOT_COPIED = new Set( [ `id`, `created_at`, `completed_at`, `deleted_at`, `todoist_id`, `project`, `project_color`, `completions` ] )

// Stored protected ranges (quoted text at capture, e.g. `Read "by fri" book`) follow their text into the edited title
const carry_masks = ( { title, literal_mask }, text ) => {
    let ranges = literal_mask || []
    try {
        if( typeof ranges === `string` ) ranges = JSON.parse( ranges )
    } catch {
        ranges = []
    }
    let from = 0
    return ranges.flatMap( ( [ start, end ] ) => {
        const piece = title.slice( start, end )
        const at = piece ? text.indexOf( piece, from ) : -1
        if( at < 0 ) return []
        from = at + piece.length
        return [ [ at, at + piece.length ] ]
    } )
}

/**
 * Reads shorthand typed into an edited title. Protected text stays text; unknown #project / @label stay in
 * the title as written (the detail never creates names silently), so they're re-parsed as protected too.
 * @returns parse_quick_add result for saving + `highlights` (incl. unknown names, shown dotted)
 */
const parse_title = ( text, ctx, kept ) => {
    const first = parse_quick_add( text, { ...ctx, literal_ranges: kept } )
    const unknown = first.spans.filter( ( { unknown } ) => unknown ).map( ( { start, end } ) => [ start, end ] )
    const final = unknown.length ? parse_quick_add( text, { ...ctx, literal_ranges: [ ...kept, ...unknown ] } ) : first
    return { ...final, highlights: first.spans.filter( ( { type } ) => type !== `literal` ) }
}

// Only what the title's shorthand actually said; a bare time keeps an existing date
const shorthand_patch = ( task, { task: parsed, spans } ) => {
    const has = type => spans.some( span => span.type === type && !span.unknown )
    return {
        literal_mask: parsed.literal_mask ?? null,
        ...( has( `date` ) || has( `recur` ) || has( `time` ) && !task.scheduled ) && { scheduled: parsed.scheduled },
        ...has( `time` ) && { time: parsed.time },
        ...has( `deadline` ) && { deadline: parsed.deadline, deadline_time: parsed.deadline_time },
        ...has( `priority` ) && { priority: parsed.priority },
        ...has( `recur` ) && { recur: parsed.recur },
        ...has( `project` ) && { project_id: parsed.project_id ?? null },
        ...has( `label` ) && { labels: [ ...new Set( [ ...task.labels || [], ...parsed.labels ] ) ] },
    }
}

// Human text for a recurrence rule, so it can be edited as text and re-parsed
const recur_text = recur => {
    if( !recur ) return ``
    if( recur.unparsed ) return recur.raw
    return recur.text || recur.raw || ``
}

/**
 * Edit buffer for one field. Follows the stored value (e.g. a change from another tab) until the user
 * edits it, so committing an untouched field never writes stale text over newer data.
 * @returns {[ string, Function, boolean, Function ]} value, setter, dirty (user edited, not yet stored),
 *   settle( stored_text ) to call after saving, since what's stored may be normalised (trimmed, re-worded)
 */
const use_field = stored => {
    const [ field, set_field ] = useState( { value: stored, base: stored } )

    // Stored value moved: adopt it unless the user holds a different edit (render-phase derived state)
    if( field.base !== stored && ( field.value === field.base || field.value === stored ) ) set_field( { value: stored, base: stored } )

    const set_value = value => set_field( current => ( { ...current, value } ) )
    const settle = value => set_field( { value, base: value } )
    return [ field.value, set_value, field.value !== field.base, settle ]
}

/**
 * Task detail: every field of one task, edited in place, saved per field on change/blur.
 * Closing (Escape, close button, unmount) commits any text still being edited, and pending
 * edits mark the tab unsaved so an automatic app update never reloads them away.
 */
export default function TaskDetail( { task, on_close } ) {

    const id = useId()
    const mark_unsaved = use_app_store( state => state.mark_unsaved )
    const { on_complete, on_open, from_id, clear_from } = use_task_actions()

    const store = use_store()
    const projects = use_projects()
    const tree = useMemo( () => project_tree( projects ), [ projects ] )
    const labels = use_labels()
    const today = use_today()
    const all_tasks = use_tasks()
    const panel_ref = useRef( null )
    const stored_recur = recur_text( task.recur )
    const [ title, set_title, title_dirty, settle_title ] = use_field( task.title )
    const [ notes, set_notes, notes_dirty, settle_notes ] = use_field( task.notes || `` )
    const [ recur_input, set_recur_input, recur_dirty, settle_recur ] = use_field( stored_recur )
    const [ label_input, set_label_input ] = useState( `` )
    const [ sub_text, set_sub_text ] = useState( `` )

    const subtasks = all_tasks.filter( ( { parent_id } ) => parent_id === task.id )
    const parent = task.parent_id && all_tasks.find( ( { id: other } ) => other === task.parent_id )

    // Opened from a subtask: bring its row into view (the flash itself is CSS, keyed on the row)
    const subs_ref = useRef( null )
    // Opened from a subtask (?from=): once its row is here (it may arrive by sync later), glow, scroll to it, then drop ?from=
    // so reload / Back don't replay it. Leaving ?from= any other way (Back) ends the glow too
    const [ flash_id, set_flash_id ] = useState( null )
    const from_row_here = !!from_id && subtasks.some( ( { id: sub_id } ) => sub_id === from_id )
    useEffect( () => {
        if( !from_id ) return set_flash_id( null )
        if( !from_row_here ) return
        set_flash_id( from_id )
        const row = subs_ref.current?.querySelector( `[data-sub-id="${ CSS.escape( from_id ) }"]` )
        const calm = matchMedia( `(prefers-reduced-motion: reduce)` ).matches
        row?.scrollIntoView( { block: `nearest`, behavior: calm ? `auto` : `smooth` } )
        const timer = setTimeout( clear_from, 2400 )
        return () => clearTimeout( timer )
    }, [ from_id, from_row_here, task.id, clear_from ] )
    const save = patch => update_task( store, task.id, patch )

    // Shorthand in an edited title is highlighted while typing, then applied and stripped on save
    const parse_ctx = () => ( {
        today,
        now: new Date().toTimeString().slice( 0, 5 ),
        projects,
        labels: labels.map( ( { name } ) => name ),
    } )
    const read_title = text => {
        const kept = carry_masks( task, text )
        const parsed = parse_title( text, parse_ctx(), kept )

        // A repeat added without a date continues from the task's own date (like the Repeats field), not from today
        const anchored = parsed.spans.some( ( { type } ) => type === `recur` ) && !parsed.spans.some( ( { type } ) => type === `date` ) && task.scheduled
        return anchored ? { ...parse_title( text, { ...parse_ctx(), today: task.scheduled, now: undefined }, kept ), highlights: parsed.highlights } : parsed
    }
    const title_highlights = useMemo( () => title_dirty ? read_title( title ).highlights : [], [ title, title_dirty, today, projects, labels, task ] ) // read_title is recreated per render

    // Each committer writes only what the user edited here
    const save_title = () => {
        if( !title_dirty || !title.trim() ) return
        const parsed = read_title( title )
        const clean = parsed.task.title.trim() || task.title
        save( { title: clean, ...shorthand_patch( task, parsed ) } )
        settle_title( clean )
    }
    const save_notes = () => {
        if( !notes_dirty ) return
        save( { notes } )
        settle_notes( notes )
    }

    // Only re-parse Repeats when its text changed, anchored on the task's own date (not today),
    // so tabbing through the field never shifts the schedule
    const save_recur = () => {
        const text = recur_input.trim()
        if( !recur_dirty ) return
        if( text === stored_recur.trim() ) return settle_recur( stored_recur )
        if( !text ) {
            save( { recur: null } )
            return settle_recur( `` )
        }
        const anchor = task.scheduled || task.deadline || today
        const { task: parsed, spans } = parse_quick_add( `x ${ text.startsWith( `every` ) ? text : `every ${ text }` }`, { today: anchor } )

        // Keep text the grammar didn't fully understand verbatim instead of half-parsing it
        const recur_span = spans.find( ( { type } ) => type === `recur` )
        const fully_parsed = parsed.recur && recur_span && parsed.title.trim() === `x`
        const recur = fully_parsed ? parsed.recur : { raw: text, unparsed: true }
        save( { recur } )
        settle_recur( recur_text( recur ) )
    }

    // Label chips save on each change; text still being typed is added on close
    const save_labels = names => set_labels( store, task.id, names )
    const commit_label_input = () => {
        const names = label_input.split( `,` ).map( name => name.trim().replace( /^@/, `` ) ).filter( Boolean )
        if( names.length ) save_labels( [ ...new Set( [ ...task.labels || [], ...names ] ) ] )
    }

    // Latest committers, for close/unmount without stale closures
    const commit_ref = useRef( null )
    commit_ref.current = () => {
        save_title()
        save_notes()
        commit_label_input()
        save_recur()
    }

    const dirty = title_dirty || notes_dirty || !!label_input.trim() || recur_dirty
    useEffect( () => mark_unsaved( id, dirty ), [ id, dirty, mark_unsaved ] )

    // Focus the panel on open (Modal restores the opener); Escape commits, then closes; unmount commits too
    useEffect( () => {
        panel_ref.current?.focus( { preventScroll: true } ) // never undo the scroll to a highlighted subtask
        // An open popover takes Escape for itself (closes natively)
        const on_key = event => event.key === `Escape` && !panel_ref.current?.querySelector( `:popover-open` ) && on_close()
        window.addEventListener( `keydown`, on_key )
        return () => {
            window.removeEventListener( `keydown`, on_key )
            commit_ref.current?.()
            mark_unsaved( id, false )
        }
    }, [ on_close, id, mark_unsaved ] )

    const add_sub = event => {
        event.preventDefault()
        if( !sub_text.trim() ) return
        const { task: parsed } = parse_quick_add( sub_text, { today, labels: labels.map( ( { name } ) => name ) } )
        add_task( store, { ...parsed, parent_id: task.id, project_id: task.project_id ?? null } )
        set_sub_text( `` )
    }

    const remove = async () => {
        delete_task( store, task.id )
        on_close()
        const saved = await flush().then( () => true, () => false )
        if( !saved ) return
        toast( t => <span>Deleted “{ plain_text( task.title ) }” <button onClick={ () => {
            restore_task( store, task.id )
            toast.dismiss( t.id )
        } }
        >Undo</button></span> )
    }

    // A done one-off leaves the dialog (and the URL); a repeating task stays open on its next date
    // A repeat stays open on its next date: ignore a double click so it can't complete two occurrences
    const completing = useRef( false )
    const complete = () => {
        if( completing.current ) return
        completing.current = true
        setTimeout( () => completing.current = false, 800 )
        on_complete( task )
        if( !is_recurring( task ) ) on_close()
    }

    // Duplicate = every stored field of the latest saved state, minus identity, stamps and import id; then open the copy
    const duplicate = () => {
        commit_ref.current()
        const latest = get_task( store, task.id ) ?? task
        const fields = Object.fromEntries( Object.entries( latest ).filter( ( [ key ] ) => !NOT_COPIED.has( key ) ) )
        const copy_id = add_task( store, fields )
        on_open( { id: copy_id } )

        // Ack only once on disk, like every other toast here
        flush().then( () => toast( `Duplicated “${ plain_text( fields.title ) }”` ), () => {} )
    }

    const copy_link = async () => {
        const url = `${ location.origin }${ location.pathname }?task=${ encodeURIComponent( task.id ) }`
        const copied = await navigator.clipboard?.writeText( url ).then( () => true, () => false )
        toast( copied ? `Link copied` : `Couldn’t copy the link` )
    }

    return <Panel ref={ panel_ref } label={ `Task: ${ plain_text( task.title ) }` } on_close={ on_close } width="48rem">
        <header>
            { parent && <div className="parent-row">
                <button type="button" className="parent" title="Open parent task" onClick={ () => on_open( parent, { from: task.id } ) }>
                    <CornerLeftUp size={ 13 } aria-hidden />Part of { plain_text( parent.title ) }
                </button>
            </div> }
            <Check $priority={ task.priority } aria-label={ `Complete ${ plain_text( task.title ) }` } onClick={ complete } />
            <ShorthandField className="title" value={ title } spans={ title_highlights } aria-label="Title"
                onChange={ ( { target: { value } } ) => set_title( value ) }
                onBlur={ save_title }
                onKeyDown={ event => event.key === `Enter` && event.currentTarget.blur() }
            />
        </header>

        <div className="tools">
            <ActionsMenu on_duplicate={ duplicate } on_copy_link={ copy_link } on_delete={ remove } />
            <ToolButton onClick={ on_close } aria-label="Close"><X size={ 20 } strokeWidth={ 1.5 } /></ToolButton>
        </div>

        <textarea className="notes" value={ notes } placeholder="Add notes…" aria-label="Notes"
            onChange={ ( { target: { value } } ) => set_notes( value ) }
            onBlur={ save_notes }
        />

        <aside aria-label="Details">
            <DateField label="Scheduled" empty="Add date" date={ task.scheduled } time={ task.time } today={ today }
                on_save={ ( { date, time } ) => save( { scheduled: date, time } ) }
            />
            <DateField label="Deadline" empty="Add deadline" deadline date={ task.deadline } time={ task.deadline_time } today={ today }
                on_save={ ( { date, time } ) => save( { deadline: date, deadline_time: time } ) }
            />
            <PriorityField priority={ task.priority } on_save={ priority => save( { priority } ) } />
            <ProjectField project_id={ task.project_id } tree={ tree } on_save={ project_id => save( { project_id } ) } />
            <div className="wide">
                <LabelsField labels={ task.labels || [] } known={ labels.map( ( { name } ) => name ) } text={ label_input } set_text={ set_label_input } on_save={ save_labels } />
            </div>
            <FieldBox className="repeat wide">
                <label className="k" htmlFor={ `${ id }-recur` }>Repeats</label>
                <input id={ `${ id }-recur` } value={ recur_input } placeholder="Doesn’t repeat" autoComplete="off"
                    onChange={ ( { target: { value } } ) => set_recur_input( value ) } onBlur={ save_recur }
                    onKeyDown={ event => event.key === `Enter` && event.currentTarget.blur() }
                />
                { task.recur?.unparsed && <span className="unparsed">Not understood, kept as written</span> }
            </FieldBox>
        </aside>

        <section className="subs" aria-label="Subtasks" ref={ subs_ref }>
            <h3>Subtasks</h3>
            { subtasks.map( sub => <div key={ sub.id } data-sub-id={ sub.id } data-flash={ sub.id === flash_id ? `` : undefined }>
                <TaskCard task={ sub } today={ today } on_complete={ on_complete } on_open={ on_open } />
            </div> ) }
            <form onSubmit={ add_sub }>
                <Plus size={ 16 } strokeWidth={ 1.5 } aria-hidden />
                <input value={ sub_text } placeholder="Add subtask" aria-label="Add subtask" onChange={ ( { target: { value } } ) => set_sub_text( value ) } />
            </form>
        </section>
    </Panel>
}
