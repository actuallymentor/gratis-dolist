import { parse_quick_add, resolve_date_label, resolve_time_phrase } from '@dolist/core'

// Date words for the task detail's Scheduled / Deadline fields

// What each field may read: "5pm by fri" in Scheduled would otherwise save the 5pm and drop the deadline
const FIELD_SPANS = { scheduled: new Set( [ `date`, `time` ] ), deadline: new Set( [ `deadline`, `time` ] ) }
const now_hhmm = () => new Date().toTimeString().slice( 0, 5 )

export const long_date = iso => new Intl.DateTimeFormat( `en-GB`, { weekday: `short`, day: `numeric`, month: `short`, timeZone: `UTC` } ).format( new Date( `${ iso }T00:00Z` ) )

/**
 * Reads typed date words the quick-add way ("tom at 5", "fri", "3/1"); a bare time keeps the current date.
 * @param {string} text - what the user typed
 * @param {Object} ctx - deadline (read as `by …`), today, the field's current date, now (HH:MM)
 * @returns {{ date: string, time?: string } | null} time only when one was typed
 */
export const read_when = ( text, { deadline, today, date, now = now_hhmm() } ) => {
    const words = text.trim()
    if( !words ) return null
    const { task, spans } = parse_quick_add( `x ${ deadline ? `by ` : `` }${ words }`, { today, now } )
    const found = deadline ? { date: task.deadline, time: task.deadline_time } : { date: task.scheduled, time: task.time }

    // Only one date's words count: "every mon", "!1", "#x", a second date or time would be dropped silently
    const allowed = FIELD_SPANS[ deadline ? `deadline` : `scheduled` ]
    const count = ( ...types ) => spans.filter( ( { type } ) => types.includes( type ) ).length
    const single = count( `date`, `deadline` ) <= 1 && count( `time` ) <= 1 && !( deadline && task.deadline_time && count( `time` ) )
    const understood = task.title.trim() === `x` && single && spans.every( ( { type, unknown } ) => !unknown && allowed.has( type ) )

    // A time alone keeps the field's own date, or today (the grammar would roll a past time to tomorrow)
    const time_only = !spans.some( ( { type } ) => type === `date` || type === `deadline` )
    if( understood && found.date ) return { date: time_only ? date || today : found.date, ...found.time && { time: found.time } }

    const time = resolve_time_phrase( words )
    return time ? { date: date || today, time } : null
}

// A time without a date (older edits allowed it) still shows, so it can't hide behind "Add date"
export const when_text = ( date, time, today ) => date ? `${ resolve_date_label( date, today ) }${ time ? ` · ${ time }` : `` }` : time || ``
