import { Fragment, memo } from 'react'
import { inline_markdown } from '@dolist/core'

// Links open in a new tab and never bubble: a click on one must not also open the task
const stop = event => event.stopPropagation()

const render = ( { type, text, href }, key ) => ( {
    link: <a key={ key } href={ href } target="_blank" rel="noopener noreferrer" onClick={ stop } onKeyDown={ stop }>{ text }</a>,
    bold: <strong key={ key }>{ text }</strong>,
    italic: <em key={ key }>{ text }</em>,
    code: <code key={ key }>{ text }</code>,
}[ type ] ?? <Fragment key={ key }>{ text }</Fragment> )

/**
 * Read-only inline markdown (core inline_markdown): links, bold, italic, code.
 * Editors show the raw source; this is the preview.
 */
function RichText( { text } ) {
    return inline_markdown( text ).map( render )
}

export default memo( RichText )
