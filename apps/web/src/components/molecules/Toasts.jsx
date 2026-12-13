import { useEffect, useRef, useState } from 'react'
import styled, { createGlobalStyle } from 'styled-components'
import toast, { ToastBar, Toaster, useToasterStore } from 'react-hot-toast'
import { X } from 'lucide-react'

// At most this many toasts on screen; a newer one pushes the oldest out (errors are never pushed out)
const VISIBLE = 3

// Dragged this far sideways, a toast is dismissed; less springs back
const SWIPE_AWAY = 70

// The library's bar is a bare frame; the pill is our Body, so a swipe moves the whole pill
const FRAME = { background: `none`, boxShadow: `none`, padding: 0, maxWidth: `min( 26rem, 100% )`, color: `inherit` }

// Phones: toasts sit centered at the top, full width minus the gutters (the library aligns each row inline)
const Placement = createGlobalStyle`
    @media ( max-width: 720px ) {
        .toasts > div { justify-content: center !important }
    }
`

const Body = styled.div`
    display: flex; align-items: center; gap: .15rem; min-width: 0; touch-action: pan-y; cursor: grab; user-select: none; -webkit-user-select: none;
    background: var(--fg); color: var(--page); border-radius: 999px; font-size: .9rem; padding: .15rem .25rem .15rem .9rem;
    box-shadow: 0 6px 20px #1a1a2e26;
    transition: transform 200ms var(--ease), opacity 200ms var(--ease);
    &[data-dragging] { transition: none; cursor: grabbing }
    &[data-leaving] { pointer-events: none } /* fading out: never catch a click meant for what's underneath */

    .message { flex: 1; min-width: 0; overflow-wrap: anywhere }

    /* Undo etc.: the toast's own text color, bold + underlined (an accent on the inverted pill fails contrast in dark mode) */
    .message button { all: unset; cursor: pointer; margin-left: .5rem; padding: .35rem .4rem; border-radius: var(--radius-sm); font-weight: 700; text-decoration: underline; text-underline-offset: 3px }
    .message button:focus-visible { box-shadow: 0 0 0 2px currentColor }

    .close {
        all: unset; flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 999px; cursor: pointer; opacity: .65;
        &:hover, &:focus-visible { opacity: 1; background: color-mix( in srgb, var(--page) 18%, transparent ) }
        &:focus-visible { box-shadow: 0 0 0 2px currentColor }
    }
`

// Older visible toasts beyond the limit leave, oldest first by creation (a re-fired id keeps its slot in the store's order)
const use_limit = () => {
    const { toasts } = useToasterStore()
    useEffect( () => {
        toasts.filter( ( { visible, type } ) => visible && type !== `error` )
            .sort( ( a, b ) => b.createdAt - a.createdAt )
            .slice( VISIBLE )
            .forEach( ( { id } ) => toast.dismiss( id ) )
    }, [ toasts ] )
}

/**
 * One toast's face: message, ×, and a sideways swipe (mouse or touch) that dismisses it.
 * Drags start on the pill itself, never on its buttons (Undo, × stay plain clicks), and only after a few pixels.
 * Gesture state lives in refs (pointer events can outrun renders); the offset is mirrored in state to paint.
 */
const Swipeable = ( { t } ) => {

    const gesture = useRef( null ) // { x, id, dragging, dx }
    const [ dx, set_dx ] = useState( 0 )
    const [ dragging, set_dragging ] = useState( false )

    // A re-fired toast (same id, e.g. completing the next occurrence) comes back centred
    useEffect( () => {
        if( t.visible ) set_dx( 0 )
    }, [ t.visible, t.createdAt ] )

    const reset = () => {
        gesture.current = null
        set_dragging( false )
        set_dx( 0 )
    }
    const on_down = event => {
        if( event.button !== 0 || event.target.closest( `button` ) ) return
        gesture.current = { x: event.clientX, id: event.pointerId, dragging: false, dx: 0 }
    }
    const on_move = event => {
        const g = gesture.current
        if( !g || event.pointerId !== g.id ) return
        if( !event.buttons ) return reset() // released somewhere we never heard about
        g.dx = event.clientX - g.x
        if( !g.dragging && Math.abs( g.dx ) < 6 ) return
        if( !g.dragging ) {
            g.dragging = true
            set_dragging( true )
            event.currentTarget.setPointerCapture?.( g.id )
        }
        set_dx( g.dx )
    }
    const on_up = event => {
        const g = gesture.current
        if( !g || event.pointerId !== g.id ) return
        gesture.current = null
        set_dragging( false )
        if( !g.dragging || Math.abs( g.dx ) < SWIPE_AWAY ) return set_dx( 0 )
        set_dx( Math.sign( g.dx ) * 480 )
        toast.dismiss( t.id )
    }

    return <ToastBar toast={ t } style={ FRAME }>
        { ( { icon, message } ) => <Body data-dragging={ dragging || undefined } data-leaving={ t.visible ? undefined : `` } inert={ !t.visible || undefined }
            style={ { transform: dx ? `translateX( ${ dx }px )` : undefined, opacity: dx ? Math.max( .2, 1 - Math.abs( dx ) / 240 ) : undefined } }
            onPointerDown={ on_down } onPointerMove={ on_move } onPointerUp={ on_up } onPointerCancel={ reset } onLostPointerCapture={ event => gesture.current && on_up( event ) }
        >
            { icon }
            <div className="message">{ message }</div>
            <button type="button" className="close" aria-label="Dismiss" onClick={ () => toast.dismiss( t.id ) }><X size={ 16 } strokeWidth={ 2 } aria-hidden /></button>
        </Body> }
    </ToastBar>
}

/**
 * App-wide toasts: top right (top center on phones), clear of the lists you read; newest 3 at most; × or swipe to dismiss.
 */
export default function Toasts() {
    use_limit()
    return <>
        <Placement />
        <Toaster position="top-right" containerClassName="toasts" containerStyle={ { top: `calc( env( safe-area-inset-top ) + 1rem )`, right: `1rem`, left: `1rem` } }
            toastOptions={ { duration: 5_000 } }
        >
            { t => <Swipeable t={ t } /> }
        </Toaster>
    </>
}
