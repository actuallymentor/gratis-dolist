import { useEffect, useRef, useState } from 'react'
import styled, { createGlobalStyle } from 'styled-components'
import toast, { ToastBar, Toaster, useToasterStore } from 'react-hot-toast'
import { X } from 'lucide-react'

// At most this many toasts on screen; a newer one pushes the oldest out (errors are never pushed out)
const VISIBLE = 3

// Dragged this far sideways, a toast is dismissed; less springs back
const SWIPE_AWAY = 70

const STYLE = { background: `var(--fg)`, color: `var(--page)`, borderRadius: `999px`, fontSize: `.9rem`, padding: `.15rem .25rem .15rem .9rem`, maxWidth: `min( 26rem, 100% )` }

// Phones: toasts sit centered at the top, full width minus the gutters (the library aligns each row inline)
const Placement = createGlobalStyle`
    @media ( max-width: 720px ) {
        .toasts > div { justify-content: center !important }
    }
`

const Body = styled.div`
    display: flex; align-items: center; gap: .15rem; min-width: 0; touch-action: pan-y; cursor: grab;
    transition: transform 200ms var(--ease), opacity 200ms var(--ease);
    &[data-dragging] { transition: none; cursor: grabbing }

    /* Actions inside a toast (Undo): quiet accent text, a real tap target */
    .message button { all: unset; cursor: pointer; margin-left: .5rem; padding: .35rem .4rem; border-radius: var(--radius-sm); color: var(--accent); font-weight: 700 }
    .message button:focus-visible { box-shadow: 0 0 0 2px var(--accent) }

    .close {
        all: unset; flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 999px; cursor: pointer; opacity: .65;
        &:hover, &:focus-visible { opacity: 1; background: color-mix( in srgb, var(--page) 18%, transparent ) }
    }
`

// Older visible toasts beyond the limit leave (the store lists newest first)
const use_limit = () => {
    const { toasts } = useToasterStore()
    useEffect( () => {
        toasts.filter( ( { visible, type } ) => visible && type !== `error` ).slice( VISIBLE ).forEach( ( { id } ) => toast.dismiss( id ) )
    }, [ toasts ] )
}

/**
 * One toast's face: message, ×, and a sideways swipe (mouse or touch) that dismisses it.
 * The drag only starts after a few pixels, so taps on Undo / × stay plain clicks.
 */
const Swipeable = ( { t } ) => {

    const start = useRef( null )
    const [ dx, set_dx ] = useState( 0 )
    const [ dragging, set_dragging ] = useState( false )

    const on_down = event => {
        if( event.button !== 0 ) return
        start.current = { x: event.clientX, id: event.pointerId }
    }
    const on_move = event => {
        if( !start.current ) return
        const moved = event.clientX - start.current.x
        if( !dragging && Math.abs( moved ) < 6 ) return
        if( !dragging ) {
            event.currentTarget.setPointerCapture( start.current.id )
            set_dragging( true )
        }
        set_dx( moved )
    }
    const on_up = () => {
        start.current = null
        if( !dragging ) return
        set_dragging( false )
        if( Math.abs( dx ) < SWIPE_AWAY ) return set_dx( 0 )
        set_dx( Math.sign( dx ) * 480 )
        toast.dismiss( t.id )
    }

    return <ToastBar toast={ t } style={ STYLE }>
        { ( { icon, message } ) => <Body data-dragging={ dragging || undefined }
            style={ { transform: dx ? `translateX( ${ dx }px )` : undefined, opacity: dx ? Math.max( .2, 1 - Math.abs( dx ) / 240 ) : undefined } }
            onPointerDown={ on_down } onPointerMove={ on_move } onPointerUp={ on_up } onPointerCancel={ on_up }
        >
            { icon }
            <span className="message">{ message }</span>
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
