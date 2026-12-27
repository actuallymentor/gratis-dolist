import { compile_search } from '@dolist/core'

// Filter query text helpers: the filter bar's GUI and autocomplete only ever rewrite the query string.
// The string stays the single source of truth (and the URL's ?q=).

// Terms, with quoted runs (#"Two words") kept whole so GUI edits never reach inside a name
const words_of = query => query.match( /(?:[^\s"“]+|["“][^"”]*["”]?)+/g ) ?? []

// Other spellings a GUI control must recognise as its own (negated: one more !)
const ALIASES = { 'has:due': [ `has:date` ], 'has:label': [ `has:labels` ], p1: [ `!1` ], p2: [ `!2` ], p3: [ `!3` ], p4: [ `!4` ] }
const forms_of = base => [ base, ...ALIASES[ base ] ?? [] ]

/**
 * The term around the caret (whitespace or parentheses delimit it)
 * @param {string} text
 * @param {number} caret
 * @returns {{ start: number, end: number, text: string }} text = the part before the caret (what autocomplete completes)
 */
export const term_at = ( text, caret ) => {
    // Parentheses, || and && bound a term too: `(#ho` completes `#ho`, `#wo||p2` keeps `||p2`
    const before = text.slice( 0, caret ).match( /[^\s()]*$/ )[ 0 ].split( /\|\||&&/ ).at( -1 )
    const [ after ] = text.slice( caret ).match( /^[^\s()]*/ )[ 0 ].split( /\|\||&&/ )
    return { start: caret - before.length, end: caret + after.length, text: before }
}

/**
 * Swap a term for an inserted one, followed by a single space
 * @returns {{ text: string, caret: number }}
 */
export const replace_term = ( text, term, insert ) => {
    const tail = text.slice( term.end ).replace( /^\s*/, `` )
    if( tail.startsWith( `)` ) ) return { text: `${ text.slice( 0, term.start ) }${ insert }${ tail }`, caret: term.start + insert.length } // hug the group's )
    return { text: `${ text.slice( 0, term.start ) }${ insert } ${ tail }`, caret: term.start + insert.length + 1 }
}

/**
 * How a term appears in the query: `has` (as written), `lacks` (with !) or `any` (absent)
 * @param {string} query
 * @param {string} base - e.g. has:deadline, recurring, p1 (aliases like has:date, !1 count too)
 */
export const mode_of = ( query, base ) => {
    const words = words_of( query ).map( word => word.toLowerCase() )
    const forms = forms_of( base )
    return words.some( word => forms.includes( word ) ) ? `has` : words.some( word => forms.includes( word.slice( 1 ) ) && word[ 0 ] === `!` ) ? `lacks` : `any`
}

// Put a term in a mode: removes every existing form (aliases too), appends the new one
export const set_mode = ( query, base, mode ) => {
    const forms = forms_of( base ).flatMap( form => [ form, `!${ form }` ] )
    const words = words_of( query ).filter( word => !forms.includes( word.toLowerCase() ) )
    if( mode === `has` ) words.push( base )
    if( mode === `lacks` ) words.push( `!${ base }` )
    return words.join( ` ` )
}

// Tap-to-cycle: any → has → lacks → any
export const cycle_mode = ( query, base ) => set_mode( query, base, { any: `has`, has: `lacks`, lacks: `any` }[ mode_of( query, base ) ] )

// has: fields worth offering (aliases like has:date still work when typed)
export const HAS_TERMS = [
    [ `has:due`, `Has a date`, `No date` ],
    [ `has:deadline`, `Has a deadline`, `No deadline` ],
    [ `has:project`, `In a project`, `No project` ],
    [ `has:label`, `Has labels`, `No labels` ],
    [ `has:time`, `Has a time`, `No time` ],
    [ `has:notes`, `Has notes`, `No notes` ],
    [ `has:parent`, `Is a subtask`, `Not a subtask` ],
]

const OTHER_TERMS = [
    [ `recurring`, `Repeats`, `One-off` ],
    ...[ 1, 2, 3, 4 ].map( n => [ `p${ n }`, `Priority ${ n }`, `Not priority ${ n }` ] ),
    [ `today`, `Scheduled or due today`, `Not today` ],
    [ `tomorrow`, `Scheduled or due tomorrow`, `Not tomorrow` ],
    [ `next week`, `Anything dated next week`, `Not next week` ],
]

// Spaces, parentheses and ||/&& would split the name: quote it
const needs_quotes = name => /[\s()]|\|\||&&/.test( name )
const project_term = path => needs_quotes( path ) ? `#"${ path }"` : `#${ path }`
const label_term = name => needs_quotes( name ) ? `@"${ name }"` : `@${ name }`

/**
 * Autocomplete for a partial term
 * @param {string} partial - the term before the caret (`#wo`, `!has:d`, `p`)
 * @param {{ projects?: Array<{ path: string, name: string }>, labels?: string[], limit?: number }} ctx - projects as project_tree rows
 * @returns {Array<{ insert: string, hint: string }>}
 */
export const suggestions = ( partial, { projects = [], labels = [], limit = 8 } = {} ) => {

    const negated = /^!(?!\d)/.test( partial )
    const base = ( negated ? partial.slice( 1 ) : partial ).toLowerCase()
    if( !base && !negated ) return []

    const candidates = [
        ...projects.map( ( { path, name } ) => [ project_term( path ), `Project`, `Not in this project`, [ path, name ] ] ),
        ...labels.map( name => [ label_term( name ), `Label`, `Without this label`, [ name ] ] ),
        ...HAS_TERMS,
        ...OTHER_TERMS,
    ]

    // #cli finds #Work/Clients: projects and labels also match by their own name
    const matches = ( [ term, , , names = [] ] ) => {
        const sigil = term[ 0 ] === `#` || term[ 0 ] === `@` ? term[ 0 ] : ``
        const typed = sigil && base.startsWith( sigil ) ? base.slice( 1 ).replace( /^"/, `` ) : null
        if( sigil ) return typed !== null && names.some( name => name.toLowerCase().startsWith( typed ) )
        return term.startsWith( base )
    }

    // A finished term stays first (Enter keeps #Work, not #Work/Clients); alone, it needs no list
    const exact = ( [ term, , , names = [] ] ) => term.toLowerCase() === base || names.some( name => `${ term[ 0 ] }${ name }`.toLowerCase() === base )
    const found = candidates.filter( matches ).sort( ( a, b ) => exact( b ) - exact( a ) )
    if( found.length === 1 && exact( found[ 0 ] ) ) return []

    return found
        .slice( 0, limit )
        .map( ( [ term, hint, negated_hint ] ) => ( { insert: negated ? `!${ term }` : term, hint: negated ? negated_hint : hint } ) )
}

/**
 * A view's query, compiled. A parser throw must never blank the view (queries come from links and other devices): it falls back to "no filter".
 * @param {string} query
 * @param {{ today: string, projects: object[], labels: string[] }} ctx
 * @returns {ReturnType<typeof compile_search>}
 */
export const compile_filter = ( query, ctx ) => {
    try {
        return compile_search( query, ctx )
    } catch ( error ) {
        console.error( `Filter query failed to compile`, error )
        return { spans: [ { type: `ignored`, start: 0, end: query.length, unknown: true } ], words: [], terms: 0, empty: true, fn: () => true }
    }
}
