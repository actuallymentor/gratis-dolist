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

    /* Rows: full-row hover tint */
    .item {
        all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: .55rem; width: 100%;
        min-height: 38px; padding: 0 .6rem; border-radius: var(--radius-sm); font-size: .94rem;
        &:hover, &:focus-visible { background: var(--sunk); box-shadow: none }
        &[aria-current="true"], &[aria-checked="true"] { font-weight: 600 }
        &.danger { color: var(--bad) }
    }
    .item svg { flex: none; color: var(--muted) }
    .item.danger svg { color: inherit }
    hr { border: 0; border-top: 1px solid var(--line-soft); margin: .3rem 0 }
`

// What arrow keys walk and what opening focuses; skips programmatic-only controls (tabindex -1)
const BUTTONS = `button:not([disabled]):not([tabindex="-1"])`
const FOCUSABLE = `input:not([disabled]):not([tabindex="-1"]), ${ BUTTONS }`

/**
 * Anchored popover (native `popover="auto"`: outside click and Escape close it, focus returns to the opener).
 * Open it from a button with `popoverTarget={ id }`. Placed under its anchor, flipped above when there's no room,
 * and kept with it while the page scrolls or the (phone) keyboard resizes the viewport.
 * Opening focuses a text input if there is one (not on touch: no surprise keyboard), else the current choice
 * (`aria-current` / `aria-checked`), else the first control. Tabbing out or scrolling the anchor out of view closes it.
 * @param {Object} props
 * @param {string} props.id
 * @param {Object} props.anchor_ref - the opening button
 * @param {'start'|'end'} [props.align] - which anchor edge to line up with
 * @param {Function} [props.on_toggle] - called with true/false as it opens/closes
 */
export default function Popover( { ref, id, anchor_ref, align = `start`, on_toggle, children, ...props } ) {

    const own_ref = useRef( null )
    const panel_ref = ref ?? own_ref

    // Latest callback without re-running the effect (which would drop listeners while open)
    const toggle_ref = useRef( on_toggle )
    toggle_ref.current = on_toggle

    useEffect( () => {
        const panel = panel_ref.current
        if( !panel ) return

        const hide = () => panel.matches( `:popover-open` ) && panel.hidePopover()

        // Visual viewport: the part not covered by a phone keyboard
        const place = event => {
            if( !anchor_ref.current?.isConnected ) return hide()
            const anchor = anchor_ref.current.getBoundingClientRect()
            const view = window.visualViewport
            const [ view_top, view_height, view_width ] = view ? [ view.offsetTop, view.height, view.width ] : [ 0, innerHeight, innerWidth ]

            // Anchor scrolled out of sight: don't float over unrelated content. A keyboard rising over the anchor
            // (visual viewport resize) isn't that: the user is typing in here
            const keyboard = event?.type === `resize` && event.target === view
            if( !keyboard && ( anchor.bottom < view_top || anchor.top > view_top + view_height ) ) return hide()

            // Never taller than what the keyboard leaves visible
            panel.style.maxHeight = `${ Math.min( 352, view_height - 16 ) }px`
            const { offsetWidth: width, offsetHeight: height } = panel
            const below = anchor.bottom + 6
            const above = anchor.top - height - 6
            const fits_below = below + height <= view_top + view_height - 8
            const top = fits_below || above < view_top + 8 ? below : above
            const left = align === `end` ? anchor.right - width : anchor.left
            panel.style.top = `${ Math.max( view_top + 8, Math.min( top, view_top + view_height - height - 8 ) ) }px`
            panel.style.left = `${ Math.min( Math.max( 8, left ), view_width - width - 8 ) }px`
        }

        const follow = [ [ window, `scroll`, true ], [ window, `resize` ], [ window.visualViewport, `resize` ], [ window.visualViewport, `scroll` ] ].filter( ( [ target ] ) => target )
        const listen = on => follow.forEach( ( [ target, type, capture ] ) => target[ on ? `addEventListener` : `removeEventListener` ]( type, place, !!capture ) )

        // Place before the first paint, so it never flashes at 0,0
        const on_before = ( { newState } ) => newState === `open` && requestAnimationFrame( () => place() )
        const on_toggle_event = ( { newState } ) => {
            const open = newState === `open`
            listen( open )
            if( open ) {
                place()
                const touch = matchMedia( `(pointer: coarse)` ).matches
                const target = !touch && panel.querySelector( `input:not([tabindex="-1"])` ) || panel.querySelector( `[aria-current="true"], [aria-checked="true"]` ) || panel.querySelector( BUTTONS )
                target?.focus( { preventScroll: true } )
            }
            toggle_ref.current?.( open )
        }

        // Tabbing out leaves nothing floating (clicks outside are native light dismiss)
        const on_focus_out = ( { relatedTarget } ) => relatedTarget && !panel.contains( relatedTarget ) && relatedTarget !== anchor_ref.current && hide()

        panel.addEventListener( `beforetoggle`, on_before )
        panel.addEventListener( `toggle`, on_toggle_event )
        panel.addEventListener( `focusout`, on_focus_out )
        return () => {
            panel.removeEventListener( `beforetoggle`, on_before )
            panel.removeEventListener( `toggle`, on_toggle_event )
            panel.removeEventListener( `focusout`, on_focus_out )
            listen( false )
        }
    }, [ panel_ref, anchor_ref, align ] )

    // Up/down walk the controls; in a text input only Down leaves it (Up keeps the input's own behaviour)
    const on_key = event => {

        // Shift+Tab off the first control closes it (focus returns to the opener) instead of leaving it open behind the focus
        if( event.key === `Tab` && event.shiftKey && event.target === event.currentTarget.querySelector( FOCUSABLE ) ) {
            event.preventDefault()
            event.currentTarget.hidePopover()
            return
        }

        if( event.key !== `ArrowDown` && event.key !== `ArrowUp` ) return
        if( event.target.matches( `input` ) && event.key === `ArrowUp` ) return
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
