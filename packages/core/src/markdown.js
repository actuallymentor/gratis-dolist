// Inline markdown for task titles: the 90% Todoist writes, nothing block-level.
//
//   [text](url) · bare https://… / www.… · **bold** · *italic* / _italic_ · `code`
//
// Pure tokenizer: the UI renders tokens, plain_text() feeds labels, toasts and aria.
// Only http(s) and mailto become links; anything else (javascript:, data:) stays text.

// Groups go by position: the phone apps' engine (Hermes) has no named groups on a RegExp built from text
const TOKEN_RX = new RegExp( [
    String.raw`\[([^\]\n]+)\]\(([^)\s]+)\)`,
    String.raw`(\b(?:https?:\/\/|www\.)[^\s<>]+)`,
    String.raw`\*\*([^*\n]+?)\*\*`,
    String.raw`(?<![\w*])\*([^*\s][^*\n]*?)\*(?![\w*])`,
    String.raw`(?<![\w_])_([^_\s][^_\n]*?)_(?![\w_])`,
    String.raw`\x60([^\x60\n]+)\x60`,
].join( `|` ), `g` )

// Sentence punctuation after a bare URL belongs to the sentence; a `)` only if unbalanced
const count = ( text, char ) => text.split( char ).length - 1
const trim_url = url => {
    let end = url.length
    const unbalanced = () => url[ end - 1 ] === `)` && count( url.slice( 0, end ), `)` ) > count( url.slice( 0, end ), `(` )
    while( end && ( /[.,;:!?'"]/.test( url[ end - 1 ] ) || unbalanced() ) ) end--
    return url.slice( 0, end )
}

// Safe href or null: relative and script-ish schemes never render as links
const safe_href = href => {
    if( /^www\./i.test( href ) ) return `https://${ href }`
    return /^(?:https?:\/\/|mailto:)/i.test( href ) ? href : null
}

// Match groups → [ type, text, href? ]; null for an unsafe link (stays literal text)
const token_of = ( [ , label, href, url, bold, italic, underscore, code ], raw ) => {
    if( label ) return safe_href( href ) && [ `link`, label, safe_href( href ) ]
    if( url ) return [ `link`, raw, safe_href( raw ) ]
    if( bold ) return [ `bold`, bold ]
    if( italic || underscore ) return [ `italic`, italic || underscore ]
    return [ `code`, code ]
}

/**
 * Split a title into tokens: { type: text|link|bold|italic|code, text, href? }.
 * Adjacent text merges, so plain titles come back as a single text token.
 */
export const inline_markdown = ( source = `` ) => {

    const tokens = []
    const push = ( type, text, href ) => {
        if( !text ) return
        const last = tokens.at( -1 )
        if( type === `text` && last?.type === `text` ) last.text += text
        else tokens.push( href ? { type, text, href } : { type, text } )
    }

    let at = 0
    for( const match of source.matchAll( TOKEN_RX ) ) {

        const [ , , , url ] = match
        const raw = url ? trim_url( url ) : match[ 0 ]
        const token = token_of( match, raw )

        // Unsafe links fall through as literal text
        if( !token ) continue

        push( `text`, source.slice( at, match.index ) )
        push( ...token )
        at = match.index + raw.length
    }
    push( `text`, source.slice( at ) )

    return tokens
}

// Title as a reader sees it: markup dropped, link labels kept
export const plain_text = source => inline_markdown( source ).map( ( { text } ) => text ).join( `` )
