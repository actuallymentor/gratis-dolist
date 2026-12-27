import { useEffect, useState } from 'react'
import styled from 'styled-components'
import { GRAMMAR_HELP, SEARCH_HELP } from '@dolist/app'
import { ACTIONS, combo_of, format_combo } from '../../modules/keymap'
import { use_app_store } from '../../stores/app'

// Keys come from the (rebindable) keymap; Enter and Esc are fixed
const keys_of = keymap => [
    ...ACTIONS.map( ( { id, label } ) => [ format_combo( keymap[ id ] ), label ] ),
    [ `Enter`, `Open selected task` ],
    [ `Esc`, `Close` ],
]

const Sheet = styled.div`
    position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 1rem; background: #1a1a2e40;

    [role="dialog"] { background: var(--surface); border-radius: var(--radius); padding: 1.25rem 1.5rem; max-width: 36rem; width: 100%; max-height: 90dvh; overflow-y: auto; box-shadow: 0 12px 32px #0003 }
    h2 { font-size: 1.1rem; margin-bottom: .75rem }
    h3 { font: 600 .85rem var(--font-body); color: var(--muted); margin: 1rem 0 .4rem }
    dl { display: grid; grid-template-columns: 8rem 1fr; gap: .4rem 1rem; margin: 0 }
    dt { font: .88rem ui-monospace, Menlo, monospace; color: var(--accent-strong) }
    dd { margin: 0; font-size: .9rem }
`

// The cheatsheet key ("?" by default) opens the grammar + shortcut sheet from anywhere (except while typing)
export default function Cheatsheet() {

    const [ open, set_open ] = useState( false )
    const keymap = use_app_store( state => state.keymap )

    useEffect( () => {
        const on_key = event => {
            const typing = /input|textarea|select/i.test( event.target.tagName ) || event.target.isContentEditable
            const combo = combo_of( event )
            if( combo && combo === keymap.cheatsheet && !typing && !document.querySelector( `:popover-open` ) ) {
                event.preventDefault() // a rebound chord (Ctrl+F) mustn't also run the browser's action
                set_open( value => !value )
            }
            if( event.key === `Escape` ) set_open( false )
        }
        window.addEventListener( `keydown`, on_key )
        return () => window.removeEventListener( `keydown`, on_key )
    }, [ keymap.cheatsheet ] )

    if( !open ) return null

    return <Sheet onClick={ () => set_open( false ) }>
        <div role="dialog" aria-label="Cheatsheet" onClick={ event => event.stopPropagation() }>
            <h2>Quick add</h2>
            <dl>{ GRAMMAR_HELP.map( ( [ term, text ] ) => [ <dt key={ term }>{ term }</dt>, <dd key={ `${ term }-d` }>{ text }</dd> ] ) }</dl>
            <h3>Search &amp; filter</h3>
            <dl>{ SEARCH_HELP.map( ( [ term, text ] ) => [ <dt key={ term }>{ term }</dt>, <dd key={ `${ term }-d` }>{ text }</dd> ] ) }</dl>
            <h3>Keys</h3>
            <dl>{ keys_of( keymap ).map( ( [ term, text ] ) => [ <dt key={ text }>{ term }</dt>, <dd key={ `${ text }-d` }>{ text }</dd> ] ) }</dl>
        </div>
    </Sheet>
}
