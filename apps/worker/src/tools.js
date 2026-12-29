import { z } from 'zod'
import { add_days, compare_plain, current_occurrence, family_index, first_occurrence, is_iso, is_recurring, open_descendants, sorter, wall_clock } from '@dolist/core'
import {
    add_task, complete_task, completed_history, delete_project, delete_task, ensure_project, get_labels, get_pref, get_projects, get_task, get_tasks,
    project_parents, project_subtree, restore_project, restore_task, uncomplete_task, update_project, update_task,
} from '@dolist/store'
import { compile_filter } from '@dolist/app/filter_query'
import { filter_families, horizons_board, project_scope, project_tree } from '@dolist/app/selectors'
import { SORTS, sort_by_id } from '@dolist/app/sorts'
import { read_recur, recur_text } from '@dolist/app/task_edit'
import { TRIAGE_QUERY } from '@dolist/app/texts'

// What an AI app can do with someone's tasks (the MCP tools): each one is its schema, its manual and its code. The code
// runs inside the user's Sync object (sync.js) on their live store, with the apps' own rules, so an agent sees what they see

export const MAX_TITLE = 500
export const MAX_NOTES = 20_000

// Lists shorten notes: get_task has them whole
const NOTES_PREVIEW = 300
const shorten = notes => `${ notes.slice( 0, NOTES_PREVIEW ) }…`

// A refusal the agent can act on: its message is the reply. Anything else thrown is a bug or a failed save
export class ToolError extends Error {}
const refuse = message => {
    throw new ToolError( message )
}

/* ── The manual ────────────────────────────────────────────────────────── */

export const INSTRUCTIONS = `Dolist is the user's task list. You can read and change all of it.

Where things are:
- Triage (get_triage): the inbox. Open tasks without a date, waiting to be sorted. Giving a task a scheduled date or deadline normally takes it out (the user can set another filter).
- Horizons (get_horizons): the plan. Open tasks by when they're due: Today (overdue included), This week (7 days, today included), This month (30), This quarter (90), Someday (later, or no date). "What's on my plate today" = lane today.
- Projects (list_projects, get_project): nested, written as paths like Work/Clients. A task is in one project or none.
- Labels (list_labels): any number per task.
- Anything else (search_tasks): words, projects, labels, dates, priorities, combined.

A task has a scheduled date (when to do it) and a deadline (when it must be done); either, both or none. Priority 1 is the most urgent, 4 the least. Subtasks are tasks with a parent_id. Dates are YYYY-MM-DD, times HH:MM (24 h), in the user's time zone; replies say what "today" is there.

Before changing or deleting, find the task and use its id: never guess one. Lists shorten long notes (notes_shortened) and leave out those of subtasks (has_notes): get_task has them whole. Link the user to an open task with its url. Delete only when asked; restore_task undoes it.`

const FILTER_SYNTAX = `Terms, combined with spaces (= and), "or", "and" and ( ): words in title or notes, in "quotes" to take them literally (quote titles: friday, p1, at 9 or every month mean something here) · #Project or #Work/Clients (one, subprojects included; the full path when a name is used twice; #"Two words") · @label, @"two words" · p1 to p4 (p1 p2 = either) · today, tomorrow, fri, 12 nov, 2030-11-12, next week (scheduled or deadline then) · by fri (deadline on or before). Past dates can't be searched: overdue tasks are in get_horizons lane today, finished ones in list_completed · recurring · has:project, has:due (has a scheduled date), has:deadline, has:label, has:time, has:notes, has:parent (is a subtask). ! before a term means not: !#work, !has:due. Examples: "#work by fri", "@errands !has:due", "(p1 or p2) and !#work".`

/* ── Input pieces ──────────────────────────────────────────────────────── */

const id = z.string().min( 1 ).max( 200 )
const task_id = id.describe( `The task's id, from any list or search` )
const project_ref = z.string().min( 1 ).max( 500 ).describe( `A project's path (Work/Clients), name or id, see list_projects` )

// Changes take only ids: a name can mean another project once the first is renamed or gone
const project_id_input = id.describe( `The project's id, from list_projects` )
const timezone = z.string().max( 100 ).nullish().describe( `IANA time zone that decides what "today" is, e.g. Europe/Amsterdam. Leave out to use the user's own` )
const paging = ( limit, max = 200 ) => ( {
    limit: z.number().int().min( 1 ).max( max ).default( limit ).describe( `How many to return, at most ${ max }` ),
    offset: z.number().int().min( 0 ).default( 0 ).describe( `Skip this many: pass next_offset from the last reply to read on` ),
} )

const date = what => z.string().nullish().describe( `${ what }, YYYY-MM-DD` )
const time = what => z.string().nullish().describe( `${ what }, HH:MM` )
const task_fields = {
    notes: z.string().max( MAX_NOTES ).nullish().describe( `Details, context or links. Markdown links and bold work` ),
    project: project_ref.nullish(),
    labels: z.array( z.string().min( 1 ).max( 100 ) ).max( 50 ).nullish().describe( `Label names; ones that don't exist yet are created` ),
    priority: z.number().int().min( 1 ).max( 4 ).nullish().describe( `1 = urgent, 2 = high, 3 = medium, 4 = low` ),
    scheduled: date( `The day to do it` ),
    time: time( `Time on the scheduled day` ),
    deadline: date( `The day it must be done by` ),
    deadline_time: time( `Time on the deadline day` ),
    repeats: z.string().max( 200 ).nullish().describe( `How it repeats, in English: "every day", "every 2 weeks", "every mon, thu", "every month", "every 3rd fri", "every! week" (counted from when it was completed). Only the rhythm: a time goes in time. A repeat has no end date, and a deadline moves along with each one` ),
    parent_id: id.nullish().describe( `Makes it a subtask of this task` ),
}

/* ── Reading ───────────────────────────────────────────────────────────── */

const is_zone = zone => {
    try {
        return !!zone && !!wall_clock( new Date(), zone )
    } catch {
        return false
    }
}

/**
 * What a tool gets besides its input. Today is a matter of time zone: the one asked for, else the user's own (the apps
 * sync it, see session.js), else UTC.
 * @param {Object} store
 * @param {{ timezone?: string }} input
 * @param {string} origin - for links
 */
export const context_of = ( store, { timezone: wanted }, origin ) => {
    if( wanted && !is_zone( wanted ) ) refuse( `Unknown time zone "${ wanted }". Use an IANA name like Europe/Amsterdam` )
    const zone = [ wanted, get_pref( store, `timezone` ), `UTC` ].find( is_zone )
    const local = ms => Object.values( wall_clock( new Date( ms ), zone ) ).join( ` ` )
    const projects = get_projects( store )
    return { today: wall_clock( new Date(), zone ).date, timezone: zone, origin, projects, tree: project_tree( projects ), local }
}

const clock = ( { today, timezone: zone } ) => ( { today, timezone: zone } )
const without_empty = fields => Object.fromEntries( Object.entries( fields ).filter( ( [ , value ] ) => value !== undefined && value !== null && value !== `` && !( Array.isArray( value ) && !value.length ) ) )

// A task as agents read it: only what's filled in, names over ids, plain dates
const show = ( task, ctx, { full = false } = {} ) => {
    const notes = task.notes ?? ``
    const shortened = !full && notes.length > NOTES_PREVIEW
    return without_empty( {
        id: task.id,
        title: task.title,
        notes: shortened ? shorten( notes ) : notes,
        notes_shortened: shortened || undefined,
        project: ctx.tree.find( project => project.id === task.project_id )?.path,
        labels: task.labels,
        priority: task.priority,
        scheduled: task.scheduled,
        time: task.time,
        deadline: task.deadline,
        deadline_time: task.deadline_time,
        repeats: recur_text( task.recur ),
        repeats_not_understood: task.recur?.unparsed,
        parent_id: task.parent_id,
        completed: task.completed_at && ctx.local( task.completed_at ),
        deleted: !!task.deleted_at || undefined,
        created: full && task.created_at ? ctx.local( task.created_at ) : undefined,
        url: task.completed_at || task.deleted_at ? undefined : `${ ctx.origin }/triage?task=${ task.id }`, // the apps open only open tasks
    } )
}

const show_brief = ( { id: sub_id, parent_id, title, notes, labels, recur, scheduled, time: at, deadline, deadline_time, priority, completed_at } ) => without_empty( { id: sub_id, parent_id, title, has_notes: !!notes || undefined, labels, repeats: recur_text( recur ), scheduled, time: at, deadline, deadline_time, priority, completed: !!completed_at || undefined } )

// A card as the apps draw it: a task with its open subtasks folded in, and which of those dates it
const show_family = ( { task, cause, parent }, index, ctx ) => without_empty( {
    ...show( task, ctx ),
    parent: parent && { id: parent.id, title: parent.title },
    subtasks: open_descendants( index, task.id ).map( ( { task: subtask } ) => show_brief( subtask ) ),
    placed_by_subtask: cause?.id,
} )

const page = ( rows, { limit, offset }, read ) => ( {
    total: rows.length,
    ...offset + limit < rows.length && { next_offset: offset + limit },
    tasks: rows.slice( offset, offset + limit ).map( read ),
} )

// The board calls its last lane `outside`; people see Someday
const lane_name = key => key === `outside` ? `someday` : key

const everything = store => {
    const tasks = get_tasks( store, { include_completed: true } )
    return { tasks, index: family_index( tasks ) }
}

// The apps' filter, plus what in it doesn't exist or doesn't parse: those terms find nothing, or are skipped
const compile = ( store, query, { today, projects } ) => {
    const search = compile_filter( query, { today, projects, labels: get_labels( store ).map( ( { name } ) => name ) } )
    const problems = [
        ...search.spans.filter( span => span.unknown ).map( ( { type, start, end } ) => type === `ignored` ? `it's too long or can't be read` : `${ query.slice( start, end ) } doesn't exist` ),
        ...( search.errors ?? [] ).map( ( { message } ) => message ),

        // The apps read a past date as plain words, which finds nothing
        ...( query.replace( /"[^"]*"/g, `` ).match( /(?<![\w-])\d{4}-\d{2}-\d{2}(?![\w-])/g ) ?? [] ).filter( day => day < today ).map( day => `${ day } is in the past` ),
    ]
    const named = search.spans.filter( span => span.type === `project` && !span.unknown ).filter( ( { start, end } ) => !query.slice( start, end ).includes( `/` ) ).map( ( { value } ) => value )
    return { fn: search.fn, problems, projects: named }
}

const find_task = ( store, wanted ) => {
    const task = get_task( store, wanted )
    if( !task ) refuse( `No task with id ${ wanted }. Find it with search_tasks` )
    return task
}
const find_live_task = ( store, wanted ) => {
    const task = find_task( store, wanted )
    if( task.deleted_at ) refuse( `That task was deleted. restore_task brings it back` )
    return task
}

// By id, by path, or by name when only one has it
const find_project = ( wanted, { tree } ) => {
    const plain = text => text.trim().replace( /^#/, `` ).replaceAll( `"`, `` ).split( `/` ).map( part => part.replace( /[\s_-]+/g, ` ` ).trim() ).join( `/` ).toLowerCase() // as the filters read names
    const exact = tree.find( ( { id: project_id, path } ) => project_id === wanted || plain( path ) === plain( wanted ) )
    if( exact ) return exact
    const named = tree.filter( ( { name } ) => plain( name ) === plain( wanted ) )
    if( named.length > 1 ) refuse( `Several projects are called "${ wanted }": ${ named.map( ( { path } ) => path ).join( `, ` ) }. Use the full path` )
    return named[ 0 ] ?? refuse( `No project "${ wanted }". See list_projects, or make it with add_project` )
}

const find_project_by_id = ( wanted, { tree } ) => tree.find( project => project.id === wanted ) ?? refuse( `No project with id ${ wanted }. See list_projects` )

const show_project = ( { id: project_id, name, path, color, parent_id }, open ) => without_empty( { id: project_id, name, path, color, parent_id, open_tasks: open } )

/* ── Writing ───────────────────────────────────────────────────────────── */

export const clean_title = title => `${ title ?? `` }`.replace( /\s+/g, ` ` ).trim()

// Where each word is: they stay text when the user edits the title later, instead of turning into a date or a project
export const words_of = title => [ ...title.matchAll( /\S+/g ) ].map( ( { 0: word, index } ) => [ index, index + word.length ] )

// Quick add takes only `every …`; agents say these too
const SAID_SHORT = { daily: `every day`, weekly: `every week`, monthly: `every month`, yearly: `every year`, annually: `every year` }
const plain_words = text => clean_title( text ).toLowerCase()

// Would this put a task under itself?
const loops = ( store, moved, parent ) => {
    const seen = new Set()
    for( let at = parent; at && !seen.has( at ); at = store.getCell( `tasks`, at, `parent_id` ) ) {
        if( at === moved ) return true
        seen.add( at )
    }
    return false
}

/**
 * An agent's fields → store fields. Left out = unchanged, null = cleared; refuses what can't be.
 * @param {Object} store
 * @param {Object} input
 * @param {Object} task - the task as it is, {} for a new one
 * @param {Object} ctx
 */
const read_fields = ( store, input, task, ctx ) => {

    const given = name => input[ name ] !== undefined
    const date_of = row => row.scheduled || row.deadline // what a series counts from
    const fields = Object.fromEntries( [ `notes`, `priority`, `scheduled`, `time`, `deadline`, `deadline_time` ].filter( given ).map( name => [ name, input[ name ] ] ) )

    if( given( `title` ) ) {
        fields.title = clean_title( input.title )
        if( !fields.title ) refuse( `A task needs a title` )
        fields.literal_mask = words_of( fields.title )
    }
    if( task.notes?.length > NOTES_PREVIEW && input.notes?.startsWith( shorten( task.notes ) ) ) refuse( `Those are the shortened notes, the rest would be lost. Read them whole with get_task first` )
    if( given( `labels` ) ) fields.labels = input.labels ?? []
    if( given( `project` ) ) fields.project_id = input.project === null ? null : find_project( input.project, ctx ).id
    if( given( `parent_id` ) ) {
        const parent = input.parent_id && find_live_task( store, input.parent_id )
        if( parent && loops( store, task.id, parent.id ) ) refuse( `A task can't be a subtask of itself` )
        fields.parent_id = parent?.id ?? null
        if( parent && !task.id && !given( `project` ) ) fields.project_id = parent.project_id ?? null // a new subtask starts in its parent's project, like in the apps
    }

    for( const name of [ `scheduled`, `deadline` ] ) if( fields[ name ] != null && !is_iso( fields[ name ] ) ) refuse( `${ name } must be a real date, YYYY-MM-DD, or null for none` )
    for( const name of [ `time`, `deadline_time` ] ) if( fields[ name ] != null && !/^([01]\d|2[0-3]):[0-5]\d$/.test( fields[ name ] ) ) refuse( `${ name } must be HH:MM, 24 h, or null for none` )

    // Repeats count from the task's own date; without one, from the first day that fits
    // (the same words again change nothing: reading them on today's date could move the series)
    if( given( `repeats` ) && ( input.repeats === null || date_of( { ...task, ...fields } ) !== date_of( task ) || plain_words( input.repeats ) !== plain_words( recur_text( task.recur ) ) ) ) {
        const dated = { ...task, ...fields }
        const said = plain_words( input.repeats ?? `` )
        const words = Object.hasOwn( SAID_SHORT, said ) ? SAID_SHORT[ said ] : said
        fields.recur = read_recur( words, dated, ctx.today )

        // The apps' reader steps over "at 9:00" or "p1": here that would be lost without a word
        const rule_of = text => text.replace( /^every /, `` )
        const half_read = fields.recur && rule_of( words ) !== rule_of( plain_words( fields.recur.raw ) )
        if(  input.repeats !== null && !fields.recur  || fields.recur?.unparsed || fields.recur?.interval < 1 || half_read ) refuse( `Can't read "${ input.repeats }" as a repeat. Try "every day", "every 2 weeks", "every mon, thu" or "every month", without a time or an end date: times have their own field, and a repeat can't end by itself` )
        if( fields.recur && !dated.scheduled && !dated.deadline ) fields.scheduled = first_occurrence( fields.recur, ctx.today )
    }

    // A time belongs to its date: it goes with it, and can't be alone
    for( const [ day, at ] of [ [ `scheduled`, `time` ], [ `deadline`, `deadline_time` ] ] ) {
        const after = { ...task, ...fields }
        if( after[ day ] || !after[ at ] || !( given( day ) || given( at ) ) ) continue
        if( fields[ at ] ) refuse( `${ at } needs a ${ day } date` )
        fields[ at ] = null
    }
    return fields
}

const PROJECT_REFUSALS = {
    name: `A project needs a name`,
    cycle: `A project can't go inside itself or its subprojects`,
    taken: `There's already a project with that name there`,
    missing: `That project doesn't exist any more`,
}

/* ── The tools ─────────────────────────────────────────────────────────── */

/**
 * name → { title, description, input (zod fields), run( store, input, ctx ) → reply }, plus what kind it is:
 * `write` = changes something, `adds` = counts towards the limit on adding, `destructive` = the app should ask first,
 * `once` = doing it twice does it twice, so never retry blindly
 */
export const TOOLS = {

    get_triage: {
        title: `Read Triage`,
        description: `Reads the user's Triage: the inbox of open tasks that still need sorting, normally those without a scheduled date or deadline. Use it for "what's in my inbox / triage", or to help sort: then give tasks a date, project or priority with update_task. The user can change what Triage shows; "filter" is what it shows now. Subtasks at every level are folded into the task's card: parent_id says what each is under.`,
        input: { ...paging( 50 ), timezone },
        run: ( store, input, ctx ) => {
            const { tasks, index } = everything( store )
            const filter = get_pref( store, `filter-triage` ) ?? TRIAGE_QUERY
            const { fn, problems } = compile( store, filter, ctx )
            return { ...clock( ctx ), ...without_empty( { filter, filter_problems: problems } ), ...page( filter_families( index, tasks, fn ), input, entry => show_family( entry, index, ctx ) ) }
        },
    },

    get_horizons: {
        title: `Read Horizons`,
        description: `Reads the user's Horizons, their plan by date: lanes today (overdue included), week (7 days, today included), month (30), quarter (90) and someday (later, or no date at all). Each task is in one lane, by its soonest date (scheduled or deadline, its own or a subtask's). Use it for "what should I do today", "what's coming up", planning and reviews. A card dated by a subtask names it in placed_by_subtask: change the dates of the subtasks, not the card's own, to move it. Lanes are cut at "limit" tasks; read on with lane + offset. The user can filter the board: cards that hides are left out and counted in hidden_by_filter (on top: the whole board), include_hidden shows them.`,
        input: {
            lane: z.enum( [ `today`, `week`, `month`, `quarter`, `someday` ] ).nullish().describe( `Only this lane. Leave out for all five` ),
            project: project_ref.nullish().describe( `Only this project and its subprojects` ),
            include_hidden: z.boolean().default( false ).describe( `Also tasks the user's own board filters hide` ),
            ...paging( 25 ),
            timezone,
        },
        run: ( store, input, ctx ) => {
            const { tasks, index } = everything( store )
            const scope = input.project ? project_scope( tasks, project_subtree( ctx.projects, find_project( input.project, ctx ).id ) ) : tasks
            const saved_filter = name => input.include_hidden ? `` : get_pref( store, name ) ?? ``
            const sort = sort_by_id( get_pref( store, `sort-horizons` ) )?.id

            // A filter can show two subtasks of one hidden card: hidden = the cards nothing is left of
            const board_filter = saved_filter( `filter-horizons` )
            const { fn, problems } = compile( store, board_filter, ctx )
            const { board, filtered, narrow } = horizons_board( index, scope, { fn, sort, today: ctx.today } )
            const hidden_cards = () => {
                const whole = horizons_board( index, scope, { fn: () => true, today: ctx.today } )
                return whole.filtered.length - new Set( filtered.map( ( { task } ) => whole.card_of( task.id ) ) ).size
            }

            const read_lane = ( { id: key, name, tasks: cards } ) => {
                const filter = saved_filter( `filter-horizons-${ key }` )
                const lane_filter = filter && compile( store, filter, ctx )
                const shown = filter ? narrow( cards, lane_filter.fn ) : { entries: cards }
                return {
                    lane: lane_name( key ),
                    name,
                    ...filter && without_empty( { filter, filter_problems: lane_filter.problems, hidden_by_filter: cards.length - shown.cards } ),
                    ...page( shown.entries, input, entry => show_family( entry, index, ctx ) ),
                }
            }
            return {
                ...clock( ctx ),
                ...board_filter && without_empty( { filter: board_filter, filter_problems: problems, hidden_by_filter: hidden_cards() } ),
                lanes: board.filter( ( { id: key } ) => !input.lane || lane_name( key ) === input.lane ).map( read_lane ),
            }
        },
    },

    get_project: {
        title: `Read a project`,
        description: `Reads one project: its subprojects and its open tasks, soonest first, those of subprojects included. It shows everything, also what the user's filter on that page hides. Use it for "what's left on X" or "how is X going". For its finished tasks use search_tasks with status completed and #project; each time a repeating one was done is only in list_completed.`,
        input: { project: project_ref, ...paging( 50 ), timezone },
        run: ( store, input, ctx ) => {
            const project = find_project( input.project, ctx )
            const { tasks, index } = everything( store )
            const ids = project_subtree( ctx.projects, project.id )
            const open = project_scope( tasks, ids )
            return {
                ...clock( ctx ),
                project: show_project( project ),
                subprojects: ctx.tree.filter( ( { id: other } ) => other !== project.id && ids.has( other ) ).map( row => show_project( row ) ),
                ...page( filter_families( index, open, () => true ), input, entry => show_family( entry, index, ctx ) ),
            }
        },
    },

    search_tasks: {
        title: `Search tasks`,
        description: `Finds tasks anywhere, open or completed, with the filter language of the Dolist app. Use it to look up a task before changing it, and for any question the other reads don't answer. An empty query returns every task with that status. ${ FILTER_SYNTAX } A project or label that doesn't exist is refused: check list_projects and list_labels. Repeating tasks stay open when done: list_completed has each time.`,
        input: {
            query: z.string().max( 500 ).default( `` ).describe( `Filter, e.g. "dentist", "#work p1", "@errands !has:due"` ),
            status: z.enum( [ `open`, `completed`, `all`, `deleted` ] ).default( `open` ).describe( `all = open and completed; deleted = what restore_task can bring back` ),
            sort: z.enum( [ `date`, ...SORTS.map( ( { id: sort_id } ) => sort_id ) ] ).default( `date` ).describe( `date = soonest of scheduled and deadline first` ),
            ...paging( 50 ),
            timezone,
        },
        run: ( store, input, ctx ) => {
            const { fn, problems, projects } = compile( store, input.query, ctx )
            projects.forEach( name => find_project( name, ctx ) ) // the parser takes the first of two namesakes: refuse, like get_project
            if( problems.length ) refuse( `Can't search "${ input.query }": ${ problems.join( `; ` ) }. To search for the words themselves, put them in "quotes"` )
            const deleted = input.status === `deleted`
            const found = get_tasks( store, { include_completed: input.status !== `open`, include_deleted: deleted } )
                .filter( task => ( input.status !== `completed` || task.completed_at ) && ( !deleted || task.deleted_at ) && fn( task ) )
                .sort( sorter( input.sort ) )
            return { ...clock( ctx ), ...page( found, input, task => show( task, ctx ) ) }
        },
    },

    get_task: {
        title: `Read a task`,
        description: `Reads one task in full: complete notes, its direct subtasks (completed ones too), its parent, and the last 20 times a repeating task was done (all of them: list_completed).`,
        input: { id: task_id, timezone },
        run: ( store, input, ctx ) => {
            const task = find_task( store, input.id )
            const { index } = everything( store )
            const parent = index.by_id.get( task.parent_id )
            const done = [ ...task.completions ?? [] ].sort( ( a, b ) => b.at - a.at ).slice( 0, 20 )
            return {
                ...clock( ctx ),
                task: without_empty( {
                    ...show( task, ctx, { full: true } ),
                    parent: parent && { id: parent.id, title: parent.title },
                    subtasks: ( index.kids.get( task.id ) ?? [] ).map( show_brief ),
                    done_before: done.map( ( { occurrence, at, skipped } ) => without_empty( { occurrence, completed: ctx.local( at ), skipped: skipped || undefined } ) ),
                } ),
            }
        },
    },

    list_projects: {
        title: `List projects`,
        description: `Lists every project with its path, color and number of open tasks (subtasks counted, subprojects not). Subprojects follow their parent.`,
        input: {},
        run: ( store, _, { tree } ) => {
            const open = Map.groupBy( get_tasks( store ), ( { project_id } ) => project_id )
            return { projects: tree.map( project => show_project( project, open.get( project.id )?.length ?? 0 ) ), open_tasks_without_project: open.get( undefined )?.length ?? 0 }
        },
    },

    list_labels: {
        title: `List labels`,
        description: `Lists every label with its number of open tasks. Read the tasks of one with search_tasks: "@label".`,
        input: {},
        run: store => {
            const open = Map.groupBy( get_tasks( store ).flatMap( ( { labels } ) => labels ), name => name )
            return { labels: get_labels( store ).map( ( { name } ) => ( { name, open_tasks: open.get( name )?.length ?? 0 } ) ) }
        },
    },

    list_completed: {
        title: `List completed`,
        description: `Lists what the user finished, latest first, repeating tasks once per time they were done. Ones marked skipped were passed over, not done. Use it for "what did I do this week" and reviews.`,
        input: { since: z.string().nullish().describe( `Only from this day on, YYYY-MM-DD` ), ...paging( 50 ), timezone },
        run: ( store, input, ctx ) => {
            if( input.since && !is_iso( input.since ) ) refuse( `since must be a real date, YYYY-MM-DD` )

            // Their day, not UTC's: skip what's surely older before asking the slow calendar
            const from = input.since ? Date.parse( add_days( input.since, -1 ) ) : 0
            const history = completed_history( store, { limit: Infinity } ).filter( ( { at } ) => at >= from && ( !input.since || compare_plain( ctx.local( at ), input.since ) >= 0 ) )
            return { ...clock( ctx ), ...page( history, input, ( { task, at, occurrence, skipped } ) => without_empty( { ...show( task, ctx ), completed: ctx.local( at ), occurrence, skipped: skipped || undefined } ) ) }
        },
    },

    add_task: {
        title: `Add task`,
        write: true,
        adds: true,
        once: true,
        description: `Adds a task. Only the title is needed: without a date it lands in Triage, where the user sorts it (unless their Triage filter leaves it out). Set a date, project, labels or priority when the user said so, not on your own guess. Put dates in the fields, not in the title. With parent_id it becomes a subtask, in its parent's project unless you give another.`,
        input: { title: z.string().min( 1 ).max( MAX_TITLE ).describe( `What to do, short, in the user's language. E.g. "Reply to Anna about the contract"` ), ...task_fields, timezone },
        run: ( store, input, ctx ) => {
            const added = add_task( store, read_fields( store, input, {}, ctx ) )
            return { ...clock( ctx ), task: show( get_task( store, added ), ctx, { full: true } ) }
        },
    },

    update_task: {
        title: `Change task`,
        write: true,
        description: `Changes a task. Only the fields you pass change; null clears one (scheduled: null takes it off the calendar). notes and labels replace what's there: to add to them, pass the old ones too (from get_task, lists shorten notes). On a repeating task a new date moves just this time when it repeats on set days (every mon, every month), and everything after it when it counts on (every 3 days). To move the whole series, pass the new date and repeats in one call. To do one early, complete it without moving it. Clearing repeats hides its earlier completions. Moving it to another project leaves its subtasks in theirs. Use it to rename, reschedule, prioritise, file under a project, or nest under another task. To finish a task use complete_task.`,
        input: { id: task_id, title: z.string().min( 1 ).max( MAX_TITLE ).optional(), ...task_fields, timezone },
        run: ( store, input, ctx ) => {
            const task = find_live_task( store, input.id )
            update_task( store, task.id, read_fields( store, input, task, ctx ) )
            return { ...clock( ctx ), task: show( get_task( store, task.id ), ctx, { full: true } ) }
        },
    },

    complete_task: {
        title: `Complete task`,
        write: true,
        once: true,
        description: `Marks a task as done, its open subtasks with it. A repeating task moves to its next date instead, its done subtasks open again for it and open ones left alone (not with repeats_not_understood: that one is done for good): the reply has the occurrence that was done and the task's new date. reopen_task undoes it.`,
        input: { id: task_id, occurrence: z.string().nullish().describe( `Repeating tasks: the date to complete, its scheduled date (or deadline without one). Pass it, so asking twice can't complete the next one too` ), skip: z.boolean().default( false ).describe( `Repeating tasks only: move on to the next date without counting this one as done` ), timezone },
        run: ( store, input, ctx ) => {
            const task = find_live_task( store, input.id )
            if( task.completed_at ) refuse( `Already completed, on ${ ctx.local( task.completed_at ) }` )
            if( input.skip && !is_recurring( task ) ) refuse( `Only a task that repeats can skip a date` )
            if( input.occurrence && is_recurring( task ) ) {
                const current = current_occurrence( task, task.completions, ctx.today ) // the one the store will complete
                const is_done = task.completions.some( done => done.occurrence === input.occurrence )
                if( input.occurrence !== current ) refuse( `${ input.occurrence } is ${ is_done ? `done already` : `not its date` }. Next to complete: ${ current }` )
            }
            const occurrence = complete_task( store, task.id, { today: ctx.today, skipped: input.skip } )
            return { ...clock( ctx ), ...occurrence && { occurrence }, task: show( get_task( store, task.id ), ctx ) }
        },
    },

    reopen_task: {
        title: `Reopen task`,
        write: true,
        once: true,
        description: `Undoes complete_task: the task is open again, with the subtasks that were completed along with it. A repeating task goes back to the date that was done last, or to the given occurrence, its subtasks as they were.`,
        input: { id: task_id, occurrence: z.string().nullish().describe( `Repeating tasks only: the date to reopen, YYYY-MM-DD (see done_before in get_task)` ), timezone },
        run: ( store, input, ctx ) => {
            const task = find_live_task( store, input.id )
            const done = task.completions ?? []
            if( input.occurrence && task.completed_at ) refuse( `The whole task is completed: reopen that first, without occurrence` )
            const known = input.occurrence ? done.some( ( { occurrence } ) => occurrence === input.occurrence ) : task.completed_at || done.length
            if( !known ) refuse( input.occurrence ? `It wasn't completed on ${ input.occurrence }` : `That task isn't completed` )
            uncomplete_task( store, task.id, input.occurrence ?? undefined )
            return { ...clock( ctx ), task: show( get_task( store, task.id ), ctx ) }
        },
    },

    delete_task: {
        title: `Delete task`,
        write: true,
        destructive: true,
        description: `Deletes a task. Only when the user asks for it: a finished task should be completed instead. Its subtasks stay, as tasks of their own in its project. restore_task brings it back.`,
        input: { id: task_id },
        run: ( store, input ) => {
            const task = find_live_task( store, input.id )
            delete_task( store, task.id )
            return { deleted: { id: task.id, title: task.title } }
        },
    },

    restore_task: {
        title: `Restore task`,
        write: true,
        description: `Brings a deleted task back (search_tasks with status deleted finds it). Subtasks it had stay tasks of their own; nest them again with update_task.`,
        input: { id: task_id, timezone },
        run: ( store, input, ctx ) => {
            const task = find_task( store, input.id )
            if( !task.deleted_at ) refuse( `That task isn't deleted` )
            restore_task( store, task.id )
            return { task: show( get_task( store, task.id ), ctx ) }
        },
    },

    add_project: {
        title: `Add project`,
        write: true,
        adds: true,
        description: `Makes a project. A path makes the levels that are missing: Work/Clients adds Clients inside Work. One that exists already is returned as it is.`,
        input: { path: z.string().min( 1 ).max( 500 ).describe( `Name, or a path like Work/Clients` ) },
        run: ( store, input ) => {
            const added = ensure_project( store, input.path ) ?? refuse( PROJECT_REFUSALS.name )
            return { project: show_project( project_tree( get_projects( store ) ).find( ( { id: project_id } ) => project_id === added ) ) }
        },
    },

    update_project: {
        title: `Change project`,
        write: true,
        description: `Renames a project or moves it inside another one, with everything in it.`,
        input: {
            id: project_id_input,
            name: z.string().min( 1 ).max( 200 ).optional().describe( `New name, without the path` ),
            parent: project_ref.nullish().describe( `The project to put it in; null = top level` ),
        },
        run: ( store, input, ctx ) => {
            const { id: project_id } = find_project_by_id( input.id, ctx )
            if( input.name?.includes( `/` ) ) refuse( `A project's name can't have a / in it. Pass just the new name, and use parent to move it` )
            const parent_id = input.parent ? find_project( input.parent, ctx ).id : input.parent
            const refused = update_project( store, project_id, { name: input.name, parent_id } )
            if( refused ) refuse( PROJECT_REFUSALS[ refused ] )
            return { project: show_project( project_tree( get_projects( store ) ).find( row => row.id === project_id ) ) }
        },
    },

    delete_project: {
        title: `Delete project`,
        write: true,
        destructive: true,
        description: `Deletes a project and its subprojects. Only when the user asks for it. Their tasks are kept, without a project. restore_project undoes it with the ids in the reply, tasks back in place.`,
        input: { id: project_id_input },
        run: ( store, input, ctx ) => {
            const { id: project_id, path } = find_project_by_id( input.id, ctx )
            return { deleted: path, ids: delete_project( store, project_id ) }
        },
    },

    restore_project: {
        title: `Restore project`,
        write: true,
        description: `Undoes delete_project.`,
        input: { ids: z.array( id ).min( 1 ).max( 500 ).describe( `The ids delete_project replied with` ) },
        run: ( store, input ) => {
            const gone = get_projects( store, { include_deleted: true } ).filter( project => project.deleted_at && input.ids.includes( project.id ) )
            if( !gone.length ) refuse( `No deleted project has those ids` )

            // Two with one path, and #Work could mean either. Where they'd land, as the apps see it: without its parent, on top
            const live = get_projects( store )
            const parent_of = project_parents( [ ...live, ...gone ] )
            const place = project => `${ parent_of.get( project.id ) ?? `` }/${ project.name.toLowerCase() }`
            const taken = new Set( live.map( place ) )
            gone.forEach( project => {
                if( taken.has( place( project ) ) ) refuse( `There's another project called "${ project.name }" there. If it's a live one, rename it first; if both are in this list, restore only one` )
                taken.add( place( project ) )
            } )

            const ids = gone.map( project => project.id )
            restore_project( store, ids )
            return { projects: project_tree( get_projects( store ) ).filter( project => ids.includes( project.id ) ).map( row => show_project( row ) ) }
        },
    },

}
