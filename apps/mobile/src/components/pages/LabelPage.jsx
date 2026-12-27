import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { AtSign, Pencil } from 'lucide-react-native'
import { label_tasks, use_family_index } from '@dolist/app'
import { delete_label, rename_label, restore_label } from '@dolist/store'
import { use_labels, use_store, use_tasks } from '@dolist/store/react'
import Button from '../atoms/Button'
import EditCard from '../atoms/EditCard'
import EmptyState from '../atoms/EmptyState'
import Input from '../atoms/Input'
import FilterBar, { FilterButton } from '../molecules/FilterBar'
import Page, { BODY, Header } from '../molecules/Page'
import TaskList from '../molecules/TaskList'
import { use_filter } from '../../hooks/use_filter'
import { use_task_actions } from '../../hooks/use_task_actions'
import { flush } from '../../modules/dolist'
import { toast } from '../../modules/toast'

// Rename (refuses a name another label has) or delete with Undo
const LabelEditor = ( { label, on_done } ) => {

    const store = use_store()
    const router = useRouter()
    const [ name, set_name ] = useState( label.name )
    const [ error, set_error ] = useState( null )

    const save = () => {
        if( !rename_label( store, label.id, name ) ) return set_error( name.trim() ? `Another label is already called that.` : `A label needs a name.` )
        on_done()
    }

    const remove = async () => {
        delete_label( store, label.id )
        if( router.canGoBack() ) router.back()
        else router.replace( `/labels` )
        const saved = await flush().then( () => true, () => false )
        if( saved ) toast( `Deleted “@${ label.name }”`, { undo: () => restore_label( store, label.id ) } )
    }

    return <EditCard error={ error } on_save={ save } on_cancel={ on_done } on_delete={ remove } delete_label="Delete label">
        <Input value={ name } label="Label name" autoFocus returnKeyType="done" onSubmitEditing={ save } onChangeText={ value => {
            set_name( value )
            set_error( null )
        } }
        />
    </EditCard>
}

/**
 * One label: its open tasks. Deleting hides it from tasks; Undo puts it back everywhere.
 */
export default function LabelPage() {

    const { id, q } = useLocalSearchParams()
    const labels = use_labels()
    const tasks = use_tasks()
    const { today, on_complete, on_open } = use_task_actions()
    const [ editing, set_editing ] = useState( false )
    const label = labels.find( row => row.id === id )
    const filter = use_filter( `label-${ id }`, { link: label && q } ) // a link to a gone label saves nothing
    const index = use_family_index()
    const all = useMemo( () => label ? label_tasks( index, tasks, label.name ) : [], [ index, tasks, label ] )
    const shown = useMemo( () => all.filter( ( { task } ) => filter.fn( task ) ), [ all, filter.fn ] )

    if( !label ) return <Page><View style={ BODY }>
        <Header title="Label" back="/labels" />
        <EmptyState icon={ AtSign } title="Label not found">It may have been deleted.</EmptyState>
    </View></Page>

    return <Page>
        <TaskList entries={ shown } index={ index } today={ today } on_complete={ on_complete } on_open={ on_open }
            header={ <>
                <Header title={ `@${ label.name }` } back="/labels" actions={ <FilterButton filter={ filter } /> } />
                { editing
                    ? <LabelEditor key={ label.id } label={ label } on_done={ () => set_editing( false ) } />
                    : <View style={ { flexDirection: `row`, marginBottom: 14 } }><Button icon={ Pencil } onPress={ () => set_editing( true ) }>Edit</Button></View> }
                <FilterBar filter={ filter } shown={ shown.length } total={ all.length } />
            </> }
            empty={ all.length
                ? <EmptyState icon={ AtSign } title="Nothing matches">No task labelled @{ label.name } fits “{ filter.q }”.</EmptyState>
                : <EmptyState icon={ AtSign } title={ `Nothing labelled @${ label.name }` }>Add @{ label.name } to a task to see it here.</EmptyState> }
        />
    </Page>
}
