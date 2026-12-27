import { parse_quick_add, resolve_date_label } from '@dolist/core'
import { add_label, add_task, ensure_project } from '@dolist/store'

// Wall-clock now (HH:MM), so "at 3pm" typed after 3pm rolls to tomorrow
export const now_hhmm = () => new Date().toTimeString().slice( 0, 5 )

/**
 * Live reading of a capture line
 * @param {string} text
 * @param {{ today: string, projects: object[], labels: object[] }} ctx - live rows
 */
export const parse_quick = ( text, { today, projects, labels } ) => parse_quick_add( text, {
    today,
    now: now_hhmm(),
    projects,
    labels: labels.map( label => label.name ?? label ),
} )

// #project / @label names that don't exist yet: never created silently, the user confirms first
export const unknown_of = ( { spans } ) => spans.filter( ( { unknown } ) => unknown )

/**
 * Adds the task a capture line describes, creating its (confirmed) unknown names first
 * @param {object} store
 * @param {string} text
 * @param {{ today: string, projects: object[], labels: object[] }} ctx
 * @param {{ project_id?: string, scheduled?: string }} [defaults] - for what the text doesn't say
 * @returns {object} the parsed task
 */
export const add_quick = ( store, text, ctx, defaults = {} ) => {

    const first = parse_quick( text, ctx )
    const unknown = unknown_of( first )
    const names = type => unknown.filter( span => span.type === type ).map( ( { value } ) => value )
    names( `project` ).forEach( name => ensure_project( store, name ) )
    names( `label` ).forEach( name => add_label( store, { name } ) )

    // Re-parse with the new names, so the task actually gets them
    const { task } = unknown.length ? parse_quick( text, { ...ctx, projects: [ ...ctx.projects, ...names( `project` ) ], labels: [ ...ctx.labels, ...names( `label` ) ] } ) : first

    // Known rows carry their id; just-created ones resolve by path
    const project_id = task.project_id ?? ( task.project ? ensure_project( store, task.project ) : defaults.project_id )
    add_task( store, {
        ...task,
        project_id: project_id ?? null,
        project: task.project ?? undefined,
        scheduled: task.scheduled ?? defaults.scheduled ?? null,
    } )
    return task
}

// Short human label for one parsed span
export const chip_text = ( { type, value, raw }, today ) => {
    if( type === `date` ) return resolve_date_label( value, today )
    if( type === `deadline` ) return `by ${ resolve_date_label( value, today ) }`
    if( type === `time` ) return value
    if( type === `priority` ) return `!${ value }`
    if( type === `project` ) return `#${ value }`
    if( type === `label` ) return `@${ value }`
    return raw
}
