import { parse_quick_add, resolve_date_label, resolve_time_phrase } from '@dolist/core'

// Date words for the task detail's Scheduled / Deadline fields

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
    const understood = task.title.trim() === `x` && !spans.some( ( { unknown } ) => unknown )
    // A time alone keeps the field's own date (the grammar would roll a past time to tomorrow)
    const time_only = !spans.some( ( { type } ) => type === `date` || type === `deadline` )
    if( understood && found.date ) return { date: time_only && date || found.date, ...found.time && { time: found.time } }

    const time = resolve_time_phrase( words )
    return time ? { date: date || today, time } : null
}

export const when_text = ( date, time, today ) => date ? `${ resolve_date_label( date, today ) }${ time ? ` · ${ time }` : `` }` : ``
