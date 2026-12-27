import { useMemo, useState } from 'react'
import { FlatList, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Columns3, FolderTree } from 'lucide-react-native'
import { open_families, project_tree, use_family_index } from '@dolist/app'
import { ensure_project } from '@dolist/store'
import { use_projects, use_store, use_tasks } from '@dolist/store/react'
import CreateLine from '../atoms/CreateLine'
import EmptyState from '../atoms/EmptyState'
import IconButton from '../atoms/IconButton'
import NavRow from '../atoms/NavRow'
import Page, { BODY, Header } from '../molecules/Page'

/**
 * All projects as a tree: open-task counts (incl. subprojects), each with a link to its own Horizons board.
 * New ones come from the line here or from quick add: #name, #Parent/Child for a subproject.
 */
export default function ProjectsPage() {

    const router = useRouter()
    const store = use_store()
    const projects = use_projects()
    const tasks = use_tasks()
    const index = use_family_index()
    const tree = useMemo( () => project_tree( projects ), [ projects ] )
    const [ draft, set_draft ] = useState( `` )

    const create = () => {
        if( !draft.trim() ) return
        ensure_project( store, draft )
        set_draft( `` )
    }

    // Cards per project (family heads, as the project page lists them), rolled up into every ancestor
    const counts = useMemo( () => {
        const parent_of = new Map( projects.map( ( { id, parent_id } ) => [ id, parent_id ] ) )
        const tally = {}
        open_families( index, tasks ).forEach( ( { task: { project_id } } ) => {
            for( let id = project_id, guard = 10; id && parent_of.has( id ) && guard; id = parent_of.get( id ), guard-- ) tally[ id ] = ( tally[ id ] || 0 ) + 1
        } )
        return tally
    }, [ projects, tasks, index ] )

    return <Page>
        <FlatList data={ tree } keyExtractor={ ( { id } ) => id } contentContainerStyle={ BODY } keyboardShouldPersistTaps="handled"
            ListHeaderComponent={ <>
                <Header title="Projects" />
                <CreateLine value={ draft } on_change={ set_draft } on_create={ create } label="New project name" placeholder="New project… Work/Clients for a subproject" button="Add project" />
            </> }
            ListEmptyComponent={ <EmptyState icon={ FolderTree } title="No projects yet">Add one above, or add a task with #name. #Work/Clients makes Clients a subproject of Work.</EmptyState> }
            renderItem={ ( { item: project } ) => <View style={ { flexDirection: `row`, alignItems: `center`, paddingLeft: project.depth * 20 } }>
                <NavRow count={ counts[ project.id ] } on_press={ () => router.push( `/projects/${ project.id }` ) }>{ project.name }</NavRow>
                <IconButton icon={ Columns3 } label={ `Horizons for ${ project.path }` } onPress={ () => router.push( `/horizons/${ project.id }` ) } />
            </View> }
        />
    </Page>
}
