// Inline markdown links in task titles: `Read [the RFC](https://…) by fri`
//
//   title_parts  → [ { text }, { text, href }, … ] for rendering
//   plain_title  → the title as a reader sees it (labels instead of markdown), for toasts and aria labels
//
// Only http(s) and mailto targets become links; anything else (javascript:, relative paths) stays literal text.

// Same shape the grammar masks, plus groups for label and target
const MD_LINK_RX = /\[([^\]\n]*)\]\(([^)\s]*)\)/g
const SAFE_HREF_RX = /^(?:https?:\/\/|mailto:)/i

/**
 * Split a title into plain and linked runs.
 * @param {string} title
 * @returns {Array<{ text: string, href?: string }>}
 */
export const title_parts = ( title = `` ) => {

    const parts = []
    let at = 0

    for( const { 0: whole, 1: label, 2: href, index } of `${ title }`.matchAll( MD_LINK_RX ) ) {
        if( !SAFE_HREF_RX.test( href ) ) continue
        if( index > at ) parts.push( { text: title.slice( at, index ) } )
        // An empty label shows the address itself
        parts.push( { text: label.trim() || href, href } )
        at = index + whole.length
    }

    if( at < title.length ) parts.push( { text: title.slice( at ) } )
    return parts
}

/**
 * The title with links reduced to their labels.
 * @param {string} title
 * @returns {string}
 */
export const plain_title = title => title_parts( title ).map( ( { text } ) => text ).join( `` )
