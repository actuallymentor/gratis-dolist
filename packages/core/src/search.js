// Search = quick-add shorthand read as a query (same grammar, same highlights):
//   #project (incl. subprojects) · @label (each required) · p1 p2 (any of) · tomorrow / next week (scheduled or deadline in that day/period)
//   by fri / by tom 16 (deadline on or before) · at 9 (that time) · every … / recurring (repeats) · anything left = words in title + notes
// Filter-only terms on top: has:project · has:due (has:date) · has:deadline · has:label · has:time · has:notes
// `!` before any term flips it: !#work · !has:deadline · !recurring · !p1 / !!1 (a bare !1 is quick add's priority 1)

import { add_days, end_of_month, end_of_week, start_of_month, start_of_week, weekday_of } from './dates.js'
import { parse_quick_add } from './grammar.js'

const fold = text => `${ text ?? `` }`.normalize( `NFD` ).replace( /\p{M}/gu, `` ).toLowerCase()

// Folded title + notes per task row: rows are replaced on edit, so the cache clears itself
const haystacks = new WeakMap()
const haystack_of = item => {
    if( !haystacks.has( item ) ) haystacks.set( item, fold( `${ item.title } ${ item.notes ?? `` }` ) )
    return haystacks.get( item )
}

// Period phrases cover their period: "next week" the whole week, "next month" the month, "this weekend" Sat–Sun.
// Everything else ("in 1 week", "fri") is the one day it resolves to
const period_of = ( { raw, value }, week_start ) => {
    const phrase = raw.toLowerCase().trim().replace( /\s+/g, ` ` )
    if( /^(?:on )?next week$/.test( phrase ) ) return [ start_of_week( value, week_start ), end_of_week( value, week_start ) ]
    if( /^(?:on )?next month$/.test( phrase ) ) return [ start_of_month( value ), end_of_month( value ) ]
    if( /weekend$/.test( phrase ) ) {
        const saturday = weekday_of( value ) === 0 ? add_days( value, -1 ) : value
        return [ saturday, add_days( saturday, 1 ) ]
    }
    return [ value, value ]
}

// Deadline on or before the cutoff; with a cutoff time, a deadline on that day must not be later (untimed = that day, kept)
const before_cutoff = ( { deadline, deadline_time }, { value, time } ) => !!deadline
    && ( deadline < value || deadline === value && ( !time || !deadline_time || deadline_time <= time ) )

const within = ( date, [ start, end ] ) => !!date && date >= start && date <= end

// One query without ! or filter-only terms: the quick-add grammar read as constraints
const compile_terms = ( query = ``, { today, week_start = 1, projects = [], labels = [] } = {} ) => {

    const { task, spans } = parse_quick_add( query, { today, week_start, projects, labels } )
    const of = type => spans.filter( span => span.type === type )

    // Unknown names can't match anything; say so by matching nothing rather than ignoring them
    const impossible = spans.some( ( { unknown } ) => unknown )

    const priorities = new Set( of( `priority` ).map( ( { value } ) => value ) )
    const wanted_labels = of( `label` ).map( ( { value } ) => fold( value ) )
    const periods = of( `date` ).map( span => period_of( span, week_start ) )
    const deadlines = of( `deadline` )
    const times = of( `time` ).map( ( { value } ) => value )
    const recurring = of( `recur` ).length > 0
    // Leftover text: "quoted phrases" match as one run (and "recurring" = the word, not the filter); the rest word by word
    const leftover = fold( task.title )
    const phrases = [ ...leftover.matchAll( /["“]([^"”]*)["”]?/g ) ].map( match => match[ 1 ].trim() ).filter( Boolean )
    const words = [ ...phrases, ...leftover.replace( /["“][^"”]*["”]?/g, ` ` ).split( /\s+/ ).filter( Boolean ) ]

    // Project = it and every subproject
    const project = of( `project` ).at( -1 )
    const project_ids = project && !project.unknown && ( () => {
        const ids = new Set( project.id ? [ project.id ] : projects.filter( row => fold( row.name ) === fold( project.value ) ).map( ( { id } ) => id ) )
        let before = -1
        while( before !== ids.size ) {
            before = ids.size
            projects.forEach( row => ids.has( row.parent_id ) && ids.add( row.id ) )
        }
        return ids
    } )()

    const fn = item => {
        if( impossible ) return false
        if( priorities.size && !priorities.has( item.priority ) ) return false
        if( project_ids && !project_ids.has( item.project_id ) ) return false
        if( wanted_labels.length ) {
            const own_labels = ( item.labels || [] ).map( fold )
            if( !wanted_labels.every( label => own_labels.includes( label ) ) ) return false
        }
        if( !periods.every( period => within( item.scheduled, period ) || within( item.deadline, period ) ) ) return false
        if( !deadlines.every( cutoff => before_cutoff( item, cutoff ) ) ) return false
        if( !times.every( time => item.time === time || item.deadline_time === time ) ) return false
        if( recurring && !item.recur ) return false
        if( !words.length ) return true
        const haystack = haystack_of( item )
        return words.every( word => haystack.includes( word ) )
    }

    return { spans, words, empty: !spans.length && !words.length, fn }
}

// has:<field> → does the task have it
export const HAS_FIELDS = {
    project: task => !!task.project_id,
    due: task => !!task.scheduled,
    date: task => !!task.scheduled,
    deadline: task => !!task.deadline,
    label: task => !!task.labels?.length,
    labels: task => !!task.labels?.length,
    time: task => !!( task.time || task.deadline_time ),
    notes: task => !!`${ task.notes ?? `` }`.trim(),
}

// Filter-only terms, whole tokens: has:x or recurring, negated by an odd number of !
const FILTER_TERM = /(?<=^|\s)(!*)(has:(\S*)|recurring)(?=$|\s)/gi

// A negation mark: ! before any term except quick add's priority token !1–!4 (!!1 negates that; !3pm is "not at 3pm")
const NOT_MARK = /(?<=^|\s)!(?![1-4](?:\s|$))(?=\S)/g

// A lone ! (nothing after it yet) means nothing
const LONE_NOT = /(?<=^|\s)!+(?=$|\s)/g

// Quoted runs (#"Two words", "kept text"); an unclosed quote runs to the end
const QUOTED = /["“][^"”]*(?:["”]|$)/g

// Longer queries are cut at a word boundary: each ! re-parses its tail, so cost grows with length × marks
export const MAX_QUERY = 500

// Blank out [start, end) so later parses keep the same offsets
const blank = ( text, start, end ) => text.slice( 0, start ) + ` `.repeat( end - start ) + text.slice( end )

// The query with quoted runs masked (same length, no spaces or marks inside): ! and has: inside names stay names
const mask_quotes = text => text.replace( QUOTED, run => `_`.repeat( run.length ) )

/**
 * Compiles a shorthand filter / search query: quick-add grammar, has: terms, `!` negation. Space = and; plain priorities = any of.
 * @param {string} query
 * @param {{ today: string, week_start?: number, projects?: object[], labels?: string[] }} ctx - projects as { id, name, parent_id } rows
 * @returns {{ spans: object[], words: string[], terms: number, empty: boolean, fn: (task: object) => boolean }}
 *   spans for highlighting (type `not` marks a `!`, type `filter` a has:/recurring term); terms = how many constraints; empty = none
 */
export const compile_search = ( query = ``, ctx = {} ) => {

    const spans = []
    const checks = []

    // Overlong: drop the tail at a word boundary, flagged so the field shows it was ignored
    if( query.length > MAX_QUERY ) {
        const cut = query.lastIndexOf( ` `, MAX_QUERY ) > 0 ? query.lastIndexOf( ` `, MAX_QUERY ) : MAX_QUERY
        spans.push( { type: `ignored`, start: cut, end: query.length, unknown: true } )
        query = query.slice( 0, cut )
    }

    let rest = query

    // 1. has:x / recurring (an empty or half-typed field constrains nothing yet)
    for( const match of mask_quotes( query ).matchAll( FILTER_TERM ) ) {
        const [ whole, not, , raw ] = match
        const start = match.index + not.length
        const field = raw?.toLowerCase()
        const known = raw === undefined || Object.hasOwn( HAS_FIELDS, field )
        const negated = not.length % 2 === 1
        if( not ) spans.push( { type: `not`, start: match.index, end: start } )
        spans.push( { type: `filter`, start, end: match.index + whole.length, ...!known && { unknown: true } } )
        if( known ) {
            const test = raw === undefined ? task => !!task.recur : HAS_FIELDS[ field ]
            checks.push( negated ? task => !test( task ) : test )
        }
        rest = blank( rest, match.index, match.index + whole.length )
    }

    // 2. !term: the grammar term (or word) right after the mark, compiled alone and flipped
    for( const match of [ ...mask_quotes( rest ).matchAll( NOT_MARK ) ] ) {
        if( rest[ match.index ] !== `!` ) continue // swallowed by an earlier negated term
        const start = match.index + 1
        const tail = rest.slice( start )
        const head = parse_quick_add( tail, ctx ).spans.find( span => span.start === 0 && span.type !== `literal` )
        const word = ( /^["“]/.test( tail ) ? tail.match( /^["“][^"”]*(?:["”]|$)/ ) : tail.match( /^\S+/ ) )?.[ 0 ] ?? `` // !"two words" = the whole phrase
        const end = start + ( head ? head.end : word.length )
        if( end === start ) continue
        const negated = compile_terms( rest.slice( start, end ), ctx )
        rest = blank( rest, match.index, end )
        if( !negated.spans.length && !negated.words.length ) continue // !"" says nothing
        spans.push( { type: `not`, start: match.index, end: start }, ...negated.spans.map( span => ( { ...span, start: span.start + start, end: span.end + start } ) ) )
        checks.push( task => !negated.fn( task ) )
    }
    for( const match of [ ...mask_quotes( rest ).matchAll( LONE_NOT ) ] ) rest = blank( rest, match.index, match.index + match[ 0 ].length )

    // 3. Everything else, as before
    const positive = compile_terms( rest, ctx )
    spans.push( ...positive.spans )
    const terms = checks.length + positive.spans.filter( ( { type } ) => type !== `literal` ).length + positive.words.length
    const fn = terms ? task => positive.fn( task ) && checks.every( check => check( task ) ) : () => true

    return { spans, words: positive.words, terms, empty: !terms, fn }
}
