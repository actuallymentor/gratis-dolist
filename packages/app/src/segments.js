// Split text into plain + highlighted segments for the overlay
export const segments_of = ( text, spans ) => {
    const sorted = [ ...spans ].filter( ( { type } ) => type !== `literal` ).sort( ( a, b ) => a.start - b.start )
    const parts = []
    let cursor = 0
    for( const span of sorted ) {
        if( span.start < cursor ) continue
        if( span.start > cursor ) parts.push( { text: text.slice( cursor, span.start ) } )
        parts.push( { text: text.slice( span.start, span.end ), span } )
        cursor = span.end
    }
    if( cursor < text.length ) parts.push( { text: text.slice( cursor ) } )
    return parts
}
