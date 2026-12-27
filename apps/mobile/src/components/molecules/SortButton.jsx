import { useState } from 'react'
import { ArrowUpDown, RotateCcw } from 'lucide-react-native'
import HeaderButton from '../atoms/HeaderButton'
import Sheet, { SheetItem } from '../atoms/Sheet'
import { SORT_OPTIONS } from '../../modules/sorts'

/**
 * The view's Sort button (in the Page header, next to Filter): a menu of sorts, one tap picks.
 * @param {{ sort?: string, on_sort: ( sort?: string ) => void }} props - undefined = the view's own order
 */
export default function SortButton( { sort, on_sort } ) {

    const [ open, set_open ] = useState( false )
    const active = SORT_OPTIONS.find( option => option.id === sort )
    const pick = next => {
        on_sort( next )
        set_open( false )
    }

    return <>
        <HeaderButton icon={ ArrowUpDown } active={ !!active || open } label={ active ? `Sort: ${ active.name }` : `Sort` } onPress={ () => set_open( true ) }>Sort</HeaderButton>
        { open && <Sheet label="Sort by" title="Sort by" on_close={ () => set_open( false ) }>
            { [ { name: `Default`, icon: RotateCcw }, ...SORT_OPTIONS ].map( ( { id, name, icon } ) => <SheetItem key={ name } icon={ icon } selected={ id === sort } on_press={ () => pick( id ) }>{ name }</SheetItem> ) }
        </Sheet> }
    </>
}
