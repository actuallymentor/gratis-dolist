import { useMemo, useState } from 'react'
import { FlatList } from 'react-native'
import { useRouter } from 'expo-router'
import { AtSign } from 'lucide-react-native'
import { add_label } from '@dolist/store'
import { use_labels, use_store, use_tasks } from '@dolist/store/react'
import CreateLine from '../atoms/CreateLine'
import EmptyState from '../atoms/EmptyState'
import NavRow from '../atoms/NavRow'
import Page, { BODY, Header } from '../molecules/Page'

/**
 * Every label with its open-task count. New ones come from here or from quick add (@name).
 */
export default function LabelsPage() {

    const router = useRouter()
    const store = use_store()
    const labels = use_labels()
    const tasks = use_tasks()
    const [ draft, set_draft ] = useState( `` )

    // Same tasks the label page lists (open, subtasks included). A Map: label names are user text (`__proto__` included)
    const counts = useMemo( () => {
        const tally = new Map()
        tasks.filter( task => !task.completed_at && !task.deleted_at )
            .forEach( ( { labels: names = [] } ) => names.forEach( name => tally.set( name, ( tally.get( name ) || 0 ) + 1 ) ) )
        return tally
    }, [ tasks ] )

    const create = () => {
        if( !draft.trim().replace( /^@/, `` ) ) return
        add_label( store, draft )
        set_draft( `` )
    }

    return <Page>
        <FlatList data={ labels } keyExtractor={ ( { id } ) => id } contentContainerStyle={ BODY } keyboardShouldPersistTaps="handled"
            ListHeaderComponent={ <>
                <Header title="Labels" back="/settings" />
                <CreateLine value={ draft } on_change={ set_draft } on_create={ create } label="New label name" placeholder="New label…" button="Add label" />
            </> }
            ListEmptyComponent={ <EmptyState icon={ AtSign } title="No labels yet">Add one above, or add a task with @name.</EmptyState> }
            renderItem={ ( { item: label } ) => <NavRow count={ counts.get( label.name ) } on_press={ () => router.push( `/labels/${ label.id }` ) }>{ `@${ label.name }` }</NavRow> }
        />
    </Page>
}
