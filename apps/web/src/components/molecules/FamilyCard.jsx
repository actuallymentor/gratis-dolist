import { memo, useState } from 'react'
import styled from 'styled-components'
import { open_children } from '@dolist/core'
import TaskCard from './TaskCard'

// Unfolded subtasks hang under their parent on a thin thread
const Kids = styled.div`
    display: grid; gap: .4rem; margin: .4rem 0 0 1rem; padding-left: .6rem; border-left: 1.5px solid var(--line);
`

/**
 * A task as a family: its card (count, cause, breadcrumb) and, once unfolded, its open subtasks, nested all the way down.
 * Fold state is per card and per visit: lists start collapsed.
 * @param {{ entry: object, index: object }} props - entry from group_families / family_of / flat_entry; index = family_index
 */
function FamilyCard( { entry, index, today, on_complete, on_open, on_move, draggable, on_drag_start } ) {

    const [ open, set_open ] = useState( false )
    const { task, cause, done, total, parent } = entry

    return <div>
        <TaskCard task={ task } today={ today } parent={ parent } cause={ cause } count={ { done, total } } open={ open } on_toggle={ () => set_open( !open ) }
            draggable={ draggable } on_drag_start={ on_drag_start } on_complete={ on_complete } on_open={ on_open } on_move={ on_move }
        />
        { open && <Kids role="list" aria-label={ `Subtasks of ${ task.title }` }>
            { open_children( index, task.id ).map( child => <div role="listitem" key={ child.task.id }>
                <FamilyCard entry={ child } index={ index } today={ today } on_complete={ on_complete } on_open={ on_open } />
            </div> ) }
        </Kids> }
    </div>
}

export default memo( FamilyCard )
