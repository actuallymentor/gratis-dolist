import { title_parts } from '@dolist/core'

/**
 * A task title with its inline markdown links live: `[label](https://…)` → <a>.
 * Web links open in a new tab; the hover title shows where a link really goes (labels can claim anything).
 * Links swallow the click, so the surrounding card doesn't also open the task.
 * `quiet_text` hides the plain runs from assistive tech where a labelled button already reads the whole title.
 */
export default function LinkedTitle( { title, quiet_text } ) {

    return title_parts( title ).map( ( { text, href }, index ) => {
        if( !href ) return quiet_text ? <span key={ index } aria-hidden>{ text }</span> : text
        const web = !href.toLowerCase().startsWith( `mailto:` )
        return <a key={ index } className="link" href={ href } title={ href } draggable={ false }
            { ...web && { target: `_blank`, rel: `noopener noreferrer` } }
            onClick={ event => event.stopPropagation() }
        >{ text }</a>
    } )
}
