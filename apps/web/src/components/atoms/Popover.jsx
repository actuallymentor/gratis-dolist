import { useEffect, useRef } from 'react'
import styled from 'styled-components'

const Panel = styled.div`
    /* Native popover: top layer, so the dialog's scroll box never clips it */
    position: fixed; inset: auto; margin: 0; padding: .3rem;
    min-width: 12rem; max-width: min( 20rem, calc( 100vw - 1rem ) ); max-height: min( 22rem, calc( 100dvh - 1rem ) ); overflow-y: auto;
    background: var(--surface); color: var(--fg); border: 1px solid var(--line); border-radius: var(--radius);
    box-shadow: 0 10px 28px #1a1a2e1f;

    &:popover-open { animation: pop 160ms var(--ease) }
    @keyframes pop { from { opacity: 0; transform: translateY( -4px ) } }

    /* Menu rows: full-row hover tint */
    .item {
        all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: .55rem; width: 100%;
        min-height: 38px; padding: 0 .6rem; border-radius: var(--radius-sm); font-size: .94rem;
        &:hover, &:focus-visible { background: var(--sunk); box-shadow: none }
        &[aria-checked="true"] { font-weight: 600 }
        &.danger { color: var(--bad) }
    }
    .item svg { flex: none; color: var(--muted) }
    .item.danger svg { color: inherit }
    hr { border: 0; border-top: 1px solid var(--line-soft); margin: .3rem 0 }
`

const FOCUSABLE = `input:not([disabled]), button:not([disabled])`

/**
 * Anchored popover (native `popover="auto"`: outside click and Escape close it, focus returns to the opener).
 * Open it from a button with `popoverTarget={ id }`. Placed under its anchor, flipped above when there's no room.
 * Arrow keys move between its controls; the first one is focused on open.
 * @param {Object} props
 * @param {string} props.id
 * @param {Object} props.anchor_ref - the opening button
 * @param {'start'|'end'} [props.align] - which anchor edge to line up with
 * @param {Function} [props.on_toggle] - called with true/false as it opens/closes
 */
export default function Popover( { ref, id, anchor_ref, align = `start`, on_toggle, children, ...props } ) {

    const own_ref = useRef( null )
    const panel_ref = ref ?? own_ref

    useEffect( () => {
        const panel = panel_ref.current
        if( !panel ) return

        const place = () => {
            const anchor = anchor_ref.current?.getBoundingClientRect()
            if( !anchor ) return
            const { offsetWidth: width, offsetHeight: height } = panel
            const below = anchor.bottom + 6
            const top = below + height > innerHeight - 8 && anchor.top - height - 6 > 8 ? anchor.top - height - 6 : below
            const left = align === `end` ? anchor.right - width : anchor.left
            panel.style.top = `${ Math.max( 8, top ) }px`
            panel.style.left = `${ Math.min( Math.max( 8, left ), innerWidth - width - 8 ) }px`
        }

        // Anything scrolling under it would detach it from its anchor: close instead
        const close = event => !panel.contains( event.target ) && panel.hidePopover()

        const on_toggle_event = ( { newState } ) => {
            const open = newState === `open`
            if( open ) {
                place()
                panel.querySelector( FOCUSABLE )?.focus()
                addEventListener( `scroll`, close, true )
                addEventListener( `resize`, place )
            } else {
                removeEventListener( `scroll`, close, true )
                removeEventListener( `resize`, place )
            }
            on_toggle?.( open )
        }

        panel.addEventListener( `toggle`, on_toggle_event )
        return () => {
            panel.removeEventListener( `toggle`, on_toggle_event )
            removeEventListener( `scroll`, close, true )
            removeEventListener( `resize`, place )
        }
    }, [ panel_ref, anchor_ref, align, on_toggle ] )

    // Up/down walk the controls, like a menu
    const on_key = event => {
        if( event.key !== `ArrowDown` && event.key !== `ArrowUp` ) return
        const items = [ ...event.currentTarget.querySelectorAll( FOCUSABLE ) ]
        const at = items.indexOf( document.activeElement )
        const next = items[ ( at + ( event.key === `ArrowDown` ? 1 : -1 ) + items.length ) % items.length ]
        event.preventDefault()
        next?.focus()
    }

    return <Panel ref={ panel_ref } id={ id } popover="auto" onKeyDown={ on_key } { ...props }>
        { children }
    </Panel>
}
