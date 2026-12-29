import { parse_quick_add } from '@dolist/core'
import { now_hhmm } from './quick_add.js'

// Task detail logic: shorthand typed into an existing title, repeats edited as text, duplicating

export const PRIORITIES = [ [ 1, `Urgent` ], [ 2, `High` ], [ 3, `Medium` ], [ 4, `Low` ] ]

// Label names typed as a comma list, with or without @
export const split_names = text => text.split( `,` ).map( name => name.trim().replace( /^@/, `` ) ).filter( Boolean )

// Identity, stamps, import id and derived view fields: a duplicate starts fresh on these
export const NOT_COPIED = new Set( [ `id`, `created_at`, `completed_at`, `deleted_at`, `todoist_id`, `project`, `project_color`, `completions` ] )
export const duplicate_fields = task => Object.fromEntries( Object.entries( task ).filter( ( [ key ] ) => !NOT_COPIED.has( key ) ) )

// Where a piece of text stands on its own: `a` isn't found inside `at`
const whole = piece => new RegExp( `(?<![\\p{L}\\p{N}])${ piece.replace( /[.*+?^${}()|[\]\\]/g, `\\$&` ) }(?![\\p{L}\\p{N}])`, `gu` )

// Stored protected ranges (quoted text at capture, e.g. `Read "by fri" book`, or every word of a task added from
// elsewhere) follow their text into the edited title, each to its own place, also when words changed order
const carry_masks = ( { title, literal_mask }, text ) => {
    let ranges = literal_mask || []
    try {
        if( typeof ranges === `string` ) ranges = JSON.parse( ranges )
    } catch {
        ranges = []
    }
    const taken = new Set()
    return ranges.flatMap( ( [ start, end ] ) => {
        const piece = title.slice( start, end )
        const found = piece && [ ...text.matchAll( whole( piece ) ) ].find( ( { index } ) => !taken.has( index ) )
        if( !found ) return []
        taken.add( found.index )
        return [ [ found.index, found.index + piece.length ] ]
    } ).sort( ( [ a ], [ b ] ) => a - b )
}

// Protected text stays text; unknown #project / @label stay in the title as written (the detail never creates
// names silently), so they're re-parsed as protected too. highlights = what to colour (unknown names dotted)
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

/**
 * Reads an edited title: what to highlight while typing, and what saving it writes
 * @param {object} task - the stored task
 * @param {string} text - the title as typed
 * @param {{ today: string, projects: object[], labels: string[] }} ctx - label names, project rows
 * @returns {{ highlights: object[], patch: object }} patch = update_task fields, title included (shorthand stripped)
 */
export const read_title = ( task, text, { today, projects, labels } ) => {
    const ctx = { today, now: now_hhmm(), projects, labels }
    const kept = carry_masks( task, text )
    const first = parse_title( text, ctx, kept )

    // A repeat added without a date continues from the task's own date (like the Repeats field), not from today
    const has = wanted => first.spans.some( ( { type } ) => type === wanted )
    const anchored = has( `recur` ) && !has( `date` ) && task.scheduled
    const parsed = anchored ? parse_title( text, { ...ctx, today: task.scheduled, now: undefined }, kept ) : first

    return { highlights: first.highlights, patch: { title: parsed.task.title.trim() || task.title, ...shorthand_patch( task, parsed ) } }
}

// Human text for a recurrence rule, so it can be edited as text and re-parsed
export const recur_text = recur => {
    if( !recur ) return ``
    if( recur.unparsed ) return recur.raw
    return recur.text || recur.raw || ``
}

/**
 * Typed repeat words → a rule, anchored on the task's own date (not today), so an edit never shifts the schedule.
 * Text the grammar doesn't fully understand is kept verbatim instead of half-parsed.
 * @param {string} words - `every week`, `week`, `3rd tue`; empty = doesn't repeat
 * @param {object} task
 * @param {string} today
 * @returns {object|null} recur
 */
export const read_recur = ( words, task, today ) => {
    const text = words.trim()
    if( !text ) return null
    const anchor = task.scheduled || task.deadline || today
    const { task: parsed, spans } = parse_quick_add( `x ${ text.startsWith( `every` ) ? text : `every ${ text }` }`, { today: anchor } )
    const fully_parsed = parsed.recur && spans.some( ( { type } ) => type === `recur` ) && parsed.title.trim() === `x`
    return fully_parsed ? parsed.recur : { raw: text, unparsed: true }
}
