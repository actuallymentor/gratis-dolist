// Inline markdown links in task titles: `Read [the RFC](https://…) by fri`
//
//   title_parts  → [ { text }, { text, href }, … ] for rendering
//   plain_title  → the title as a reader sees it (labels instead of markdown), for toasts and aria labels
//
// Only well-formed http(s) and mailto targets become links; anything else
// (javascript:, relative paths, bare or malformed `https://`) stays literal text.

// Label has no brackets, target allows one level of balanced parens (`wiki/Foo_(bar)`).
// Both classes exclude their own openers, so hostile input like "[[[[" or "[a]([a](" stays linear.
const MD_LINK_RX = /\[([^[\]\n]*)\]\(((?:[^()\s]|\([^()\s]*\))*)\)/g

// Must parse as a URL: web links need `//` and a host (`https:x.io` would resolve against the app), mail links an address
const is_safe_href = href => {
    if( /^https?:/i.test( href ) && !/^https?:\/\//i.test( href ) ) return false
    try {
        const { protocol, host, pathname } = new URL( href )
        return [ `http:`, `https:` ].includes( protocol ) ? !!host : protocol === `mailto:` && !!pathname
    } catch {
        return false
    }
}

/**
 * Split a title into plain and linked runs.
 * @param {string} title
 * @returns {Array<{ text: string, href?: string }>}
 */
export const title_parts = title => {

    const text = `${ title ?? `` }`
    const parts = []
    let at = 0

    for( const { 0: whole, 1: label, 2: href, index } of text.matchAll( MD_LINK_RX ) ) {
        if( !is_safe_href( href ) ) continue
        if( index > at ) parts.push( { text: text.slice( at, index ) } )
        // An empty label shows the address itself
        parts.push( { text: label.trim() || href, href } )
        at = index + whole.length
    }

    if( at < text.length ) parts.push( { text: text.slice( at ) } )
    return parts
}

/**
 * The title with links reduced to their labels.
 * @param {string} title
 * @returns {string}
 */
export const plain_title = title => title_parts( title ).map( ( { text } ) => text ).join( `` )
