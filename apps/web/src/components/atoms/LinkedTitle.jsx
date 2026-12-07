import { title_parts } from '@dolist/core'

/**
 * A task title with its inline markdown links live: `[label](https://…)` → <a>.
 * Links open in a new tab and swallow the click, so the surrounding card doesn't also open the task.
 */
export default function LinkedTitle( { title } ) {

    return title_parts( title ).map( ( { text, href }, index ) => href
        ? <a key={ index } className="link" href={ href } target="_blank" rel="noopener noreferrer" onClick={ event => event.stopPropagation() }>{ text }</a>
        : text
    )
}
