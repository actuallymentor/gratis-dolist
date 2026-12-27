import { useMemo } from 'react'
import { FlatList, View } from 'react-native'
import { CircleCheck, RotateCcw } from 'lucide-react-native'
import { plain_text } from '@dolist/core'
import { completed_history, uncomplete_task } from '@dolist/store'
import { use_store, use_tasks } from '@dolist/store/react'
import Button from '../atoms/Button'
import EmptyState from '../atoms/EmptyState'
import RichText from '../atoms/RichText'
import T from '../atoms/T'
import Page, { BODY, Header } from '../molecules/Page'
import { flush } from '../../modules/dolist'
import { themed } from '../../modules/theme'
import { toast } from '../../modules/toast'

const use_styles = themed( c => ( {
    row: { flexDirection: `row`, alignItems: `center`, gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.line_soft },
} ) )

const when = at => new Date( at ).toLocaleString( undefined, { day: `numeric`, month: `short`, hour: `2-digit`, minute: `2-digit` } )

// Completed history, newest first, with Reopen
export default function CompletedPage() {

    const styles = use_styles()
    const store = use_store()
    const tasks = use_tasks( { include_completed: true } )
    const history = useMemo( () => completed_history( store, { limit: 200 } ), [ store, tasks ] )

    // Say so only once on disk, like every other change
    const reopen = async ( task, occurrence ) => {
        uncomplete_task( store, task.id, occurrence )
        const saved = await flush().then( () => true, () => false )
        if( saved ) toast( `Reopened “${ plain_text( task.title ) }”` )
    }

    return <Page>
        <FlatList data={ history } keyExtractor={ ( { task, occurrence } ) => `${ task.id }:${ occurrence || `` }` } contentContainerStyle={ BODY }
            ListHeaderComponent={ <Header title="Completed" back="/settings" /> }
            ListEmptyComponent={ <EmptyState icon={ CircleCheck } title="Nothing completed yet">Finished tasks are kept here, so you can reopen them.</EmptyState> }
            renderItem={ ( { item: { task, occurrence, at } } ) => <View style={ styles.row }>
                <View style={ { flex: 1 } }>
                    <T style={ { textDecorationLine: `line-through` } }><RichText text={ task.title } /></T>
                    <T tone="muted" size={ 13 }>{ when( at ) }</T>
                </View>
                <Button icon={ RotateCcw } label={ `Reopen ${ plain_text( task.title ) }` } onPress={ () => reopen( task, occurrence ) }>Reopen</Button>
            </View> }
        />
    </Page>
}
