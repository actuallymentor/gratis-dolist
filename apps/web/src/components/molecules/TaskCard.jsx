import { memo } from 'react'
import { Link } from 'react-router'
import styled from 'styled-components'
import { ArrowRightLeft, CalendarDays, ChevronRight, Clock, CornerDownRight, CornerLeftUp, Flag, Hash, Repeat, Tag } from 'lucide-react'
import { plain_text, resolve_date_label } from '@dolist/core'
import Check from '../atoms/Check'
import RichText from '../atoms/RichText'
import { hex_of } from '../../modules/colors'

const Card = styled.article`
    position: relative;
    display: grid; grid-template-columns: auto 1fr auto; gap: .2rem .6rem; align-items: start;
    padding: .6rem .75rem; border-radius: var(--radius-sm);
    background: var(--surface); border: 1px solid var(--line-soft);
    transition: border-color 160ms var(--ease), opacity 300ms var(--ease), transform 300ms var(--ease);

    &:hover { border-color: var(--line) }
    &[data-leaving] { opacity: 0; transform: translateX( 8px ) }
    &[draggable="true"] { cursor: grab }

    .title { all: unset; cursor: pointer; font-size: .95rem; font-weight: 500; line-height: 1.35; overflow-wrap: anywhere }
    .title a { color: var(--accent); text-decoration: underline; text-underline-offset: 2px; cursor: pointer }
    .title a:hover { text-decoration-thickness: 2px }
    .title code { font: .85em ui-monospace, monospace; padding: 0 .25em; border-radius: 4px; background: var(--sunk) }

    /* Keyboard selection (j/k, Tab) lights the whole card */
    &:has( .title:focus-visible ) { border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-tint) }
    .move {
        all: unset; cursor: pointer; display: inline-grid; place-items: center; width: 32px; height: 32px; margin: -.35rem -.4rem 0 0;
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

    /* Project: a link to its task list; colored projects read as a soft tinted chip */
    .meta .project {
        display: inline-flex; align-items: center; gap: .22rem; color: inherit; text-decoration: none; border-radius: 999px;
        padding: .3rem .4rem; margin: -.3rem -.4rem; /* ~28px target, same footprint */
        &:hover, &:focus-visible { color: var(--fg); text-decoration: underline }
        &[data-color] { background: color-mix( in srgb, var(--project) 16%, transparent ); color: var(--fg); padding: .05rem .5rem; margin: -.05rem 0; position: relative }
        &[data-color]::after { content: ''; position: absolute; inset: -.3rem -.1rem } /* ~28px target like the plain chip */
        &[data-color]:hover, &[data-color]:focus-visible { background: color-mix( in srgb, var(--project) 26%, transparent ); text-decoration: none }
        &[data-color] svg { color: var(--project) }
    }

    /* Family: breadcrumb to a parent shown elsewhere, the subtask that dated this card, the fold toggle */
    .crumb {
        all: unset; grid-column: 2; grid-row: 1; cursor: pointer; display: inline-flex; align-items: center; gap: .25rem; justify-self: start;
        padding: .3rem .4rem; margin: -.45rem -.4rem -.3rem; border-radius: var(--radius-sm); /* ~32px target, same look */
        font-size: .75rem; color: var(--faint); overflow-wrap: anywhere;
        &:hover, &:focus-visible { color: var(--fg); text-decoration: underline }
    }
    /* With a crumb: check + title drop to row 2, the Move button spans both */
    &[data-crumb] {
        > :nth-child( 2 ) { grid-row: 2; grid-column: 1 }
        .title { grid-row: 2; grid-column: 2 }
        > :nth-child( 4 ) { grid-row: 1 / 3; grid-column: 3 }
        .meta { grid-row: 3 }
    }
    .meta .cause { color: var(--accent-strong) }
    .meta .cause.late { color: var(--bad) }
    .meta .fold {
        all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: .15rem; padding: .45rem .5rem; margin: -.45rem -.5rem; /* ~32px target */
        border-radius: 999px; font-variant-numeric: tabular-nums;
        &:hover, &:focus-visible { background: var(--sunk); color: var(--fg) }
        svg:last-child { transition: transform 160ms var(--ease) }
        &[aria-expanded="true"] svg:last-child { transform: rotate( 90deg ) }
    }
`

/**
 * One task: check, title (opens detail), quiet meta line.
 * Family props (all optional): parent = breadcrumb above the title; cause = subtask that dated this card;
 * done_count / total_count = subtasks, a fold toggle while some are open (open, on_toggle); hide_project on children sharing the parent's.
 * Stateless apart from props; memoized because lanes render many.
 */
function TaskCard( { task, today, done, leaving, draggable, on_complete, on_open, on_move, on_drag_start, parent, cause, done_count = 0, total_count = 0, open, on_toggle, hide_project } ) {

    const { priority, scheduled, deadline, deadline_time, time, labels = [], project, project_id, project_color, recur } = task
    const tint = hex_of( project_color )
    const late = scheduled && scheduled < today
    const cause_date = cause && [ cause.scheduled, cause.deadline ].filter( Boolean ).sort()[ 0 ]
    const title = plain_text( task.title )

    // Title is a div-button: real <a> links can't nest inside <button>. Enter/Space open it like one.
    const open_task = () => on_open?.( task )
    const on_title_key = event => {
        if( event.target !== event.currentTarget || ![ `Enter`, ` ` ].includes( event.key ) ) return
        event.preventDefault()
        open_task()
    }

    return <Card data-leaving={ leaving || undefined } draggable={ draggable || undefined } onDragStart={ on_drag_start } data-task-id={ task.id } data-crumb={ parent ? `` : undefined }>
        { parent && <button className="crumb" title="Open parent task" onClick={ () => on_open?.( parent, { from: task.id } ) }><CornerLeftUp size={ 12 } aria-hidden />{ plain_text( parent.title ) }</button> }
        <Check $priority={ priority } $done={ done } aria-label={ `Complete ${ title }` } onClick={ () => on_complete?.( task ) } />
        <div className="title" role="button" tabIndex={ 0 } onClick={ open_task } onKeyDown={ on_title_key }><RichText text={ task.title } /></div>
        { on_move ? <button className="move" aria-label={ `Move ${ title }` } title="Move (M)" onClick={ () => on_move( task ) }><ArrowRightLeft size={ 16 } strokeWidth={ 1.5 } /></button> : <span /> }
        <div className="meta">
            { total_count > done_count && <button className="fold" aria-expanded={ !!open } aria-label={ `${ open ? `Hide` : `Show` } subtasks of ${ title }, ${ done_count } of ${ total_count } done` } onClick={ on_toggle }>
                { done_count }/{ total_count }<ChevronRight size={ 12 } aria-hidden />
            </button> }
            { total_count > 0 && total_count === done_count && <span title="All subtasks done">{ done_count }/{ total_count }</span> }
            { cause && <span className={ `cause${ cause_date < today ? ` late` : `` }` } title={ `Dated by subtask “${ plain_text( cause.title ) }”` }>
                <CornerDownRight size={ 12 } aria-hidden />{ resolve_date_label( cause_date, today ) } · { plain_text( cause.title ) }
            </span> }
            { scheduled && <span className={ late ? `late` : undefined }><CalendarDays size={ 12 } aria-hidden />{ resolve_date_label( scheduled, today ) }</span> }
            { time && <span><Clock size={ 12 } aria-hidden />{ time }</span> }
            { deadline && <span className="deadline" title="Deadline"><Flag size={ 12 } aria-hidden />{ resolve_date_label( deadline, today ) }{ deadline_time && ` ${ deadline_time }` }</span> }
            { recur && <span title="Repeats"><Repeat size={ 12 } aria-label="Repeats" /></span> }
            { project && !hide_project && <Link className="project" to={ `/projects/${ project_id }` } draggable={ false } title={ `Open project ${ project }` }
                data-color={ tint ? `` : undefined } style={ tint ? { '--project': tint } : undefined }
            ><Hash size={ 12 } aria-hidden />{ project }</Link> }
            { labels.map( label => <span key={ label }><Tag size={ 12 } aria-hidden />{ label }</span> ) }
        </div>
    </Card>
}

export default memo( TaskCard )
