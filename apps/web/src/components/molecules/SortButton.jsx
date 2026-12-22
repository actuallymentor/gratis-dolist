import { useId, useRef, useState } from 'react'
import styled from 'styled-components'
import { ArrowUpDown, Check, RotateCcw } from 'lucide-react'
import HeaderButton from '../atoms/HeaderButton'
import Popover from '../atoms/Popover'
import { SORT_OPTIONS } from '../../modules/sorts'

const Menu = styled( Popover )`
    .item .check { margin-left: auto; color: var(--accent-strong) }
`

const Label = styled.span`
    white-space: nowrap;
    @media ( max-width: 560px ) { b { display: none } } /* phones: the tint says it's on, the menu says which */
    b { font-weight: 600 }
`

/**
 * The view's Sort button (goes in the Page header, next to Filter): a menu of sorts, one tap picks.
 * @param {Object} props
 * @param {string} [props.sort] - active sort id (see SORT_OPTIONS); undefined = the view's own order
 * @param {( sort?: string ) => void} props.on_sort
 */
export default function SortButton( { sort, on_sort } ) {

    const id = useId()
    const anchor = useRef( null )
    const box = useRef( null )
    const [ open, set_open ] = useState( false )
    const active = SORT_OPTIONS.find( option => option.id === sort )

    const pick = next => {
        on_sort( next )
        box.current?.hidePopover()
    }

    return <>
        <HeaderButton ref={ anchor } type="button" popoverTarget={ id } aria-haspopup="menu" aria-expanded={ open } data-active={ !!active || undefined }
            aria-label={ active ? `Sort: ${ active.name }` : `Sort` }
        >
            <ArrowUpDown size={ 17 } strokeWidth={ 1.5 } aria-hidden /><Label>Sort{ active && <b>: { active.name }</b> }</Label>
        </HeaderButton>

        <Menu id={ id } ref={ box } anchor_ref={ anchor } align="end" role="menu" aria-label="Sort by" on_toggle={ set_open }>
            { [ { name: `Default`, icon: RotateCcw }, ...SORT_OPTIONS ].map( ( { id: option, name, icon: Icon } ) => <button key={ name } type="button" className="item"
                role="menuitemradio" aria-checked={ option === sort } onClick={ () => pick( option ) }
            >
                <Icon size={ 16 } strokeWidth={ 1.5 } aria-hidden />{ name }
                { option === sort && <Check className="check" size={ 16 } strokeWidth={ 2 } aria-hidden /> }
            </button> ) }
        </Menu>
    </>
}
