import { useId, useRef, useState } from 'react'
import styled from 'styled-components'
import { AlarmClock, CalendarDays, Check, Copy, Ellipsis, Flag, Hash, Link, Search, Trash2, X } from 'lucide-react'
import { add_days, start_of_week } from '@dolist/core'
import Popover from '../atoms/Popover'
import { long_date, read_when, when_text } from '../../modules/when'

/* ///////////////////////////////
// Shared pieces
// /////////////////////////////*/

// Label above, value below: the value is a quiet button that opens its editor
export const FieldBox = styled.div`
    display: grid; gap: .1rem;

    > .k { font-size: .78rem; font-weight: 600; color: var(--muted) }
    .value {
        all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: .45rem; flex-wrap: wrap;
        min-height: 36px; padding: .2rem .5rem; margin: 0 -.5rem; border-radius: var(--radius-sm); font-size: .94rem; overflow-wrap: anywhere;
        transition: background 160ms var(--ease);
        &:hover { background: color-mix( in srgb, var(--fg) 5%, transparent ) }
        &:focus-visible { box-shadow: 0 0 0 5px var(--accent-tint), 0 0 0 1px var(--accent) }
        &[data-empty] { color: var(--faint) }
        svg { flex: none; color: var(--muted) }
        &[data-empty] svg { color: var(--faint) }
    }
`

const Field = ( { label, children } ) => <FieldBox><span className="k" aria-hidden>{ label }</span>{ children }</FieldBox>


/* ///////////////////////////////
// Dates: type shorthand, or pick
// /////////////////////////////*/

const WhenBox = styled( Popover )`
    width: 19.5rem; padding: .6rem;

    .when { width: 100%; min-height: 40px; padding: 0 .7rem; font-size: 1rem; border: 1px solid var(--line); border-radius: var(--radius-sm); background: var(--page) }
    .echo { font-size: .85rem; color: var(--accent-strong); margin: .4rem .2rem .55rem; min-height: 1.3em }
    .echo[data-miss] { color: var(--faint) }
    .picks { display: flex; flex-wrap: wrap; gap: .35rem }
    .picks button, .pick-cal {
        all: unset; cursor: pointer; position: relative; display: inline-flex; align-items: center; gap: .3rem;
        min-height: 32px; padding: 0 .7rem; border-radius: 999px; background: var(--sunk); font-size: .88rem;
        &:hover { background: var(--line-soft) }
        &:focus-visible { box-shadow: 0 0 0 5px var(--accent-tint), 0 0 0 1px var(--accent) }
    }
    .pick-cal input { position: absolute; inset: 0; opacity: 0; pointer-events: none; width: 100% }
    .clear { margin-top: .45rem }
`

/**
 * Scheduled or deadline: shows the value, opens a box to type it ("tom at 5") with a live reading,
 * quick picks and the native calendar. A typed date keeps the existing time unless a time was typed.
 * @param {Object} props
 * @param {boolean} [props.deadline] - read "fri at 5" as a deadline (by …)
 * @param {Function} props.on_save - ( { date, time } ), null values clear
 */
export function DateField( { label, empty, deadline, date, time, today, on_save } ) {

    const id = useId()
    const anchor = useRef( null )
    const box = useRef( null )
    const calendar = useRef( null )
    const [ text, set_text ] = useState( `` )
    const reading = read_when( text, { deadline, today, date } )
    const Icon = deadline ? AlarmClock : CalendarDays

    const apply = ( next_date, next_time = time ) => {
        on_save( { date: next_date, time: next_date ? next_time ?? null : null } )
        box.current?.hidePopover()
    }

    const on_key = event => {
        if( event.key !== `Enter` ) return
        event.preventDefault()
        if( reading ) apply( reading.date, reading.time )
    }

    // Native picker opens from the chip; not every browser has showPicker
    const open_calendar = () => {
        try {
            calendar.current.showPicker()
        } catch {
            calendar.current.focus()
        }
    }

    const shown = when_text( date, time, today )
    const picks = [ [ `Today`, today ], [ `Tomorrow`, add_days( today, 1 ) ], [ `Next week`, add_days( start_of_week( today ), 7 ) ] ]

    return <Field label={ label }>
        <button ref={ anchor } className="value" popoverTarget={ id } data-empty={ !date || undefined } data-value={ date || `` } data-time={ time || `` } aria-label={ `${ label }: ${ shown || `none` }` }>
            <Icon size={ 16 } strokeWidth={ 1.5 } aria-hidden />{ shown || empty }
        </button>

        <WhenBox id={ id } ref={ box } anchor_ref={ anchor } on_toggle={ open => open && set_text( `` ) }>
            <input className="when" value={ text } aria-label={ `${ label } in words` } autoComplete="off" enterKeyHint="done"
                placeholder={ deadline ? `fri at 5, 3/1, next month` : `tom at 5, fri, in 3 days` }
                onChange={ ( { target: { value } } ) => set_text( value ) } onKeyDown={ on_key }
            />
            <p className="echo" data-miss={ text && !reading || undefined } aria-live="polite">
                { reading ? `→ ${ long_date( reading.date ) }${ reading.time ?? time ? ` · ${ reading.time ?? time }` : `` }` : text ? `Not understood yet` : `` }
            </p>
            <div className="picks">
                { picks.map( ( [ name, iso ] ) => <button key={ name } onClick={ () => apply( iso ) }>{ name }</button> ) }
                <span className="pick-cal" role="button" tabIndex={ 0 } aria-label="Pick from calendar" onClick={ open_calendar } onKeyDown={ event => ( event.key === `Enter` || event.key === ` ` ) && open_calendar() }>
                    <CalendarDays size={ 15 } strokeWidth={ 1.5 } aria-hidden />
                    <input ref={ calendar } type="date" tabIndex={ -1 } aria-hidden value={ date || `` } onChange={ ( { target: { value } } ) => value && apply( value ) } />
                </span>
            </div>
            { date && <button className="item clear" onClick={ () => apply( null ) }><X size={ 16 } strokeWidth={ 1.5 } aria-hidden />Clear { label.toLowerCase() }</button> }
        </WhenBox>
    </Field>
}

/* ///////////////////////////////
// Priority and project menus
// /////////////////////////////*/

export const PRIORITIES = [ [ 1, `Urgent` ], [ 2, `High` ], [ 3, `Medium` ], [ 4, `Low` ] ]

const Tinted = styled.span`
    display: inline-flex; align-items: center; gap: .45rem; font-weight: 600;
    color: ${ ( { $p } ) => `var(--p${ $p })` };
    svg { color: inherit !important }
`

export function PriorityField( { priority, on_save } ) {

    const id = useId()
    const anchor = useRef( null )
    const box = useRef( null )
    const name = PRIORITIES.find( ( [ value ] ) => value === priority )?.[ 1 ]
    const pick = value => {
        on_save( value )
        box.current?.hidePopover()
    }

    return <Field label="Priority">
        <button ref={ anchor } className="value" popoverTarget={ id } data-empty={ !name || undefined } data-value={ priority || `` } aria-label={ `Priority: ${ name || `none` }` }>
            { name
                ? <Tinted $p={ priority }><Flag size={ 16 } strokeWidth={ 1.5 } aria-hidden />!{ priority } { name }</Tinted>
                : <><Flag size={ 16 } strokeWidth={ 1.5 } aria-hidden />Add priority</> }
        </button>
        <Popover id={ id } ref={ box } anchor_ref={ anchor } role="menu" aria-label="Priority">
            { PRIORITIES.map( ( [ value, label ] ) => <button key={ value } className="item" role="menuitemradio" aria-checked={ value === priority } onClick={ () => pick( value ) }>
                <Tinted $p={ value }><Flag size={ 16 } strokeWidth={ 1.5 } aria-hidden />!{ value } { label }</Tinted>
            </button> ) }
            <hr />
            <button className="item" role="menuitemradio" aria-checked={ !priority } onClick={ () => pick( null ) }>No priority</button>
        </Popover>
    </Field>
}

const ProjectBox = styled( Popover )`
    .find { display: flex; align-items: center; gap: .4rem; padding: 0 .5rem; margin-bottom: .25rem; border-bottom: 1px solid var(--line-soft) }
    .find input { all: unset; flex: 1; min-height: 38px; font-size: 1rem }
    .find svg { color: var(--faint) }
    .item .check { margin-left: auto; color: var(--accent-strong) }
`

/**
 * Project picker: the tree as a menu, with a filter once there are enough projects to need one.
 * @param {Object[]} props.tree - project_tree rows ( id, name, depth, path )
 */
export function ProjectField( { project_id, tree, on_save } ) {

    const id = useId()
    const anchor = useRef( null )
    const box = useRef( null )
    const [ filter, set_filter ] = useState( `` )
    const current = tree.find( project => project.id === project_id )
    const words = filter.trim().toLowerCase()
    const shown = words ? tree.filter( ( { name } ) => name.toLowerCase().includes( words ) ) : tree
    const pick = value => {
        on_save( value )
        box.current?.hidePopover()
    }

    return <Field label="Project">
        <button ref={ anchor } className="value" popoverTarget={ id } data-empty={ !current || undefined } data-value={ project_id || `` } aria-label={ `Project: ${ current?.name || `none` }` }>
            <Hash size={ 16 } strokeWidth={ 1.5 } aria-hidden />{ current?.name || `Add project` }
        </button>
        <ProjectBox id={ id } ref={ box } anchor_ref={ anchor } role="menu" aria-label="Project" on_toggle={ open => open && set_filter( `` ) }>
            { tree.length > 6 && <label className="find"><Search size={ 16 } strokeWidth={ 1.5 } aria-hidden />
                <input value={ filter } placeholder="Find project" aria-label="Find project" onChange={ ( { target: { value } } ) => set_filter( value ) }
                    onKeyDown={ event => event.key === `Enter` && shown[ 0 ] && pick( shown[ 0 ].id ) }
                />
            </label> }
            { shown.map( project => <button key={ project.id } className="item" role="menuitemradio" aria-checked={ project.id === project_id }
                style={ { paddingLeft: `${ .6 + ( words ? 0 : project.depth ) * .9 }rem` } } onClick={ () => pick( project.id ) }
            >
                <Hash size={ 15 } strokeWidth={ 1.5 } aria-hidden />{ project.name }
                { project.id === project_id && <Check className="check" size={ 15 } strokeWidth={ 2 } aria-hidden /> }
            </button> ) }
            { !words && <><hr /><button className="item" role="menuitemradio" aria-checked={ !project_id } onClick={ () => pick( null ) }>No project</button></> }
        </ProjectBox>
    </Field>
}

/* ///////////////////////////////
// Labels: chips + typed add
// /////////////////////////////*/

const Chips = styled.div`
    display: flex; flex-wrap: wrap; gap: .3rem; align-items: center; min-height: 36px; padding: .2rem 0;

    .chip { display: inline-flex; align-items: center; gap: .1rem; height: 26px; padding: 0 .15rem 0 .55rem; border-radius: 999px; background: var(--surface); border: 1px solid var(--line); font-size: .85rem }
    .chip button { all: unset; cursor: pointer; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 999px; color: var(--muted) }
    .chip button:hover { background: var(--sunk); color: var(--fg) }
    .chip button:focus-visible { box-shadow: 0 0 0 3px var(--accent-tint) }
    input { all: unset; flex: 1; min-width: 6rem; min-height: 28px; font-size: .94rem }
    input::placeholder { color: var(--faint) }
`

const split_names = text => text.split( `,` ).map( name => name.trim().replace( /^@/, `` ) ).filter( Boolean )

/**
 * Label chips: × removes, typing adds (Enter or comma; existing names autocomplete). Backspace on an empty
 * input removes the last chip. The text still being typed is the caller's, so closing the dialog can commit it.
 */
export function LabelsField( { labels, known, text, set_text, on_save } ) {

    const list_id = useId()
    const add = () => {
        const names = split_names( text )
        if( names.length ) on_save( [ ...new Set( [ ...labels, ...names ] ) ] )
        set_text( `` )
    }
    const on_key = event => {
        if( event.key === `Enter` || event.key === `,` ) {
            event.preventDefault()
            add()
        }
        if( event.key === `Backspace` && !text && labels.length ) on_save( labels.slice( 0, -1 ) )
    }

    return <Field label="Labels">
        <Chips>
            { labels.map( name => <span key={ name } className="chip">{ name }
                <button aria-label={ `Remove label ${ name }` } onClick={ () => on_save( labels.filter( other => other !== name ) ) }><X size={ 14 } strokeWidth={ 1.5 } aria-hidden /></button>
            </span> ) }
            <input value={ text } list={ list_id } aria-label="Add label" placeholder={ labels.length ? `Add` : `Add labels` } autoComplete="off" enterKeyHint="done"
                onChange={ ( { target: { value } } ) => set_text( value ) } onKeyDown={ on_key } onBlur={ add }
            />
            <datalist id={ list_id }>{ known.filter( name => !labels.includes( name ) ).map( name => <option key={ name } value={ name } /> ) }</datalist>
        </Chips>
    </Field>
}

/* ///////////////////////////////
// ⋯ actions
// /////////////////////////////*/

const ToolButton = styled.button`
    all: unset; cursor: pointer; display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; border-radius: 999px; color: var(--muted);
    &:hover { background: color-mix( in srgb, var(--fg) 6%, transparent ); color: var(--fg) }
    &:focus-visible { box-shadow: 0 0 0 5px var(--accent-tint) }
`
export { ToolButton }

export function ActionsMenu( { on_duplicate, on_copy_link, on_delete } ) {

    const id = useId()
    const anchor = useRef( null )
    const box = useRef( null )
    const run = action => () => {
        box.current?.hidePopover()
        action()
    }

    return <>
        <ToolButton ref={ anchor } popoverTarget={ id } aria-label="More actions"><Ellipsis size={ 20 } strokeWidth={ 1.5 } /></ToolButton>
        <Popover id={ id } ref={ box } anchor_ref={ anchor } align="end" role="menu" aria-label="Task actions">
            <button className="item" role="menuitem" onClick={ run( on_duplicate ) }><Copy size={ 16 } strokeWidth={ 1.5 } aria-hidden />Duplicate</button>
            <button className="item" role="menuitem" onClick={ run( on_copy_link ) }><Link size={ 16 } strokeWidth={ 1.5 } aria-hidden />Copy link</button>
            <hr />
            <button className="item danger" role="menuitem" onClick={ run( on_delete ) }><Trash2 size={ 16 } strokeWidth={ 1.5 } aria-hidden />Delete task</button>
        </Popover>
    </>
}
