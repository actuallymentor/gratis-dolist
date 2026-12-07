import { memo, useRef } from 'react'
import styled from 'styled-components'
import { ArrowRightLeft, CalendarDays, Clock, Flag, Hash, Repeat, Tag } from 'lucide-react'
import { plain_title, resolve_date_label } from '@dolist/core'
import Check from '../atoms/Check'
import LinkedTitle from '../atoms/LinkedTitle'

const Card = styled.article`
    position: relative;
    display: grid; grid-template-columns: auto 1fr auto; gap: .2rem .6rem; align-items: start;
    padding: .6rem .75rem; border-radius: var(--radius-sm);
    background: var(--surface); border: 1px solid var(--line-soft);
    transition: border-color 160ms var(--ease), opacity 300ms var(--ease), transform 300ms var(--ease);

    &:hover { border-color: var(--line) }
    &[data-leaving] { opacity: 0; transform: translateX( 8px ) }
    &[draggable="true"] { cursor: grab }

    /* Stretched open button: covers the card, so the visible title can hold real links (a button can't) */
    .title { all: unset; position: absolute; inset: 0; border-radius: inherit; cursor: pointer }
    .text { font-size: .95rem; font-weight: 500; line-height: 1.35; overflow-wrap: anywhere; pointer-events: none }

    /* Everything clickable sits above the open button; links get a taller hit area for thumbs */
    > button:not( .title ), .link { position: relative; z-index: 1; pointer-events: auto }
    .link { color: var(--accent-strong); text-decoration: underline; text-underline-offset: 2px; padding: .3em 0 }

    /* Keyboard selection (j/k, Tab) lights the whole card, also while one of its links holds focus */
    &:has( .title:focus-visible, .link:focus-visible ) { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-tint) }
    .move {
        all: unset; position: relative; z-index: 1; cursor: pointer; display: inline-grid; place-items: center; width: 32px; height: 32px; margin: -.35rem -.4rem 0 0;
        border-radius: 999px; color: var(--faint); opacity: 0; transition: opacity 160ms var(--ease);
        &:hover, &:focus-visible { background: var(--sunk); color: var(--fg); opacity: 1 }
    }
    &:hover .move, &:focus-within .move { opacity: 1 }
    @media ( hover: none ) { .move { opacity: 1 } }
    .meta { grid-column: 2; display: flex; gap: .6rem; flex-wrap: wrap; font-size: .78rem; color: var(--muted) }
    .meta:empty { display: none }
    .meta span { display: inline-flex; align-items: center; gap: .22rem }
    .late { color: var(--bad) }
    .deadline svg { color: var(--bad) }
`

/**
 * One task: check, title (opens detail), quiet meta line.
 * Stateless apart from props; memoized because lanes render many.
 */
function TaskCard( { task, today, done, leaving, draggable, on_complete, on_open, on_move, on_drag_start } ) {

    const { title, priority, scheduled, deadline, deadline_time, time, labels = [], project, recur } = task
    const late = scheduled && scheduled < today
    const label = plain_title( title )

    // A draggable card drags even when the gesture starts on a link (draggable=false only covers the link's own URL drag)
    const from_link = useRef( false )
    const note_origin = event => from_link.current = !!event.target.closest?.( `.link` )
    const drag_start = event => from_link.current ? event.preventDefault() : on_drag_start?.( event )

    return <Card data-leaving={ leaving || undefined } draggable={ draggable || undefined } onPointerDown={ note_origin } onDragStart={ drag_start } data-task-id={ task.id }>
        <Check $priority={ priority } $done={ done } aria-label={ `Complete ${ label }` } onClick={ () => on_complete?.( task ) } />
        { /* Open button first in DOM: after j/k selects it, Tab walks on into its links */ }
        <button className="title" aria-label={ label } onClick={ () => on_open?.( task ) } />
        <span className="text"><LinkedTitle title={ title } quiet_text /></span>
        { on_move ? <button className="move" aria-label={ `Move ${ label }` } title="Move (M)" onClick={ () => on_move( task ) }><ArrowRightLeft size={ 16 } strokeWidth={ 1.5 } /></button> : <span /> }
        <div className="meta">
            { scheduled && <span className={ late ? `late` : undefined }><CalendarDays size={ 12 } aria-hidden />{ resolve_date_label( scheduled, today ) }</span> }
            { time && <span><Clock size={ 12 } aria-hidden />{ time }</span> }
            { deadline && <span className="deadline" title="Deadline"><Flag size={ 12 } aria-hidden />{ resolve_date_label( deadline, today ) }{ deadline_time && ` ${ deadline_time }` }</span> }
            { recur && <span title="Repeats"><Repeat size={ 12 } aria-label="Repeats" /></span> }
            { project && <span><Hash size={ 12 } aria-hidden />{ project }</span> }
            { labels.map( label => <span key={ label }><Tag size={ 12 } aria-hidden />{ label }</span> ) }
        </div>
    </Card>
}

export default memo( TaskCard )
