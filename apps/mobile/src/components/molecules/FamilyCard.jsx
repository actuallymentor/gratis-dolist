import { createContext, memo, useCallback, useContext, useMemo, useState } from 'react'
import { View } from 'react-native'
import { open_children } from '@dolist/core'
import TaskCard from './TaskCard'
import { themed } from '../../modules/theme'

// family_index for unfolded cards. Context, not a prop: an index rebuild re-renders only open families, never every card
export const FamilyIndex = createContext( null )

// Unfolded subtasks hang under their parent on a thin thread
const use_styles = themed( c => ( {
    kids: { gap: 6, marginTop: 6, marginLeft: 16, paddingLeft: 10, borderLeftWidth: 1.5, borderLeftColor: c.line },
} ) )

// Open subtasks of one task, each a family of its own (nested all the way down)
const Children = ( { task, today, on_complete, on_open } ) => {
    const index = useContext( FamilyIndex )
    const kids = useMemo( () => index ? open_children( index, task.id ) : [], [ index, task.id ] )
    return <View style={ use_styles().kids }>
        { kids.map( child => <FamilyCard key={ child.task.id } entry={ child } today={ today } on_complete={ on_complete } on_open={ on_open } inherited_project={ task.project_id } /> ) }
    </View>
}

/**
 * A task as a family: its card (count, cause, breadcrumb) and, once unfolded, its open subtasks.
 * Lists start collapsed. Unfolded, the cause chip steps aside (the child shows its date).
 * @param {{ entry: object, inherited_project?: string }} props - entry from group_families / family_of / flat_entry;
 *   inherited_project = the parent's project, hidden on children that share it
 */
function FamilyCard( { entry, today, on_complete, on_open, on_move, inherited_project } ) {

    const [ open, set_open ] = useState( false )
    const toggle = useCallback( () => set_open( was => !was ), [] )
    const { task, cause, done, total, parent } = entry

    return <View>
        <TaskCard task={ task } today={ today } parent={ parent } cause={ open ? null : cause } done_count={ done } total_count={ total } open={ open } on_toggle={ toggle }
            hide_project={ !!inherited_project && task.project_id === inherited_project } on_complete={ on_complete } on_open={ on_open } on_move={ on_move }
        />
        { open && <Children task={ task } today={ today } on_complete={ on_complete } on_open={ on_open } /> }
    </View>
}

// Entries are rebuilt on every store change; compare what the card shows, so untouched cards skip rendering
const same_entry = ( a, b ) => a.task === b.task && a.cause === b.cause && a.parent === b.parent && a.done === b.done && a.total === b.total
const same_props = ( prev, next ) => Object.keys( next ).every( key => key === `entry` ? same_entry( prev.entry, next.entry ) : prev[ key ] === next[ key ] )

export default memo( FamilyCard, same_props )
