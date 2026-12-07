import { title_parts } from '@dolist/core'

/**
 * A task title with its inline markdown links live: `[label](https://…)` → <a>.
 * Web links open in a new tab; the hover title shows where a link really goes (labels can claim anything).
 * Links swallow the click and never start a drag, so the surrounding card neither opens nor moves.
 */
export default function LinkedTitle( { title } ) {

    return title_parts( title ).map( ( { text, href }, index ) => {
        if( !href ) return text
        const web = !href.toLowerCase().startsWith( `mailto:` )
        return <a key={ index } className="link" href={ href } title={ href } draggable={ false }
            { ...web && { target: `_blank`, rel: `noopener noreferrer` } }
            onClick={ event => event.stopPropagation() }
        >{ text }</a>
    } )
}
