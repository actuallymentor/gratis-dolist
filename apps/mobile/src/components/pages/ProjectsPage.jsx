import { useMemo, useState } from 'react'
import { FlatList, View } from 'react-native'
import { useRouter } from 'expo-router'
import { ChevronDown, ChevronRight, Columns3, FolderTree } from 'lucide-react-native'
import { hex_of, open_families, project_tree, use_family_index, visible_tree } from '@dolist/app'
import { ensure_project } from '@dolist/store'
import { use_projects, use_store, use_tasks } from '@dolist/store/react'
import CreateLine from '../atoms/CreateLine'
import EmptyState from '../atoms/EmptyState'
import IconButton from '../atoms/IconButton'
import NavRow from '../atoms/NavRow'
import Page, { BODY, Header } from '../molecules/Page'
import { use_collapsed } from '../../hooks/use_collapsed'

/**
 * All projects as a tree: open-task counts (incl. subprojects), each with a link to its own Horizons board.
 * A project with subprojects folds; the fold stays on this device.
 * New ones come from the line here or from quick add: #name, #Parent/Child for a subproject.
 */
export default function ProjectsPage() {

    const router = useRouter()
    const store = use_store()
    const projects = use_projects()
    const tasks = use_tasks()
    const index = use_family_index()
    const [ collapsed, toggle ] = use_collapsed()
    const tree = useMemo( () => visible_tree( project_tree( projects ), id => collapsed.has( id ) ), [ projects, collapsed ] )
    const [ draft, set_draft ] = useState( `` )

    const create = () => {
        if( !draft.trim() ) return
        const id = ensure_project( store, draft )
        set_draft( `` )

        // Inside a folded project it would be out of sight: unfold down to it
        const parent_of = child => store.getCell( `projects`, child, `parent_id` )
        for( let parent = id && parent_of( id ), guard = 10; parent && guard; parent = parent_of( parent ), guard-- ) if( collapsed.has( parent ) ) toggle( parent )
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
                <NavRow count={ counts[ project.id ] } color={ hex_of( project.color ) ?? null } on_press={ () => router.push( `/projects/${ project.id }` ) }>{ project.name }</NavRow>
                { project.has_children && <IconButton icon={ collapsed.has( project.id ) ? ChevronRight : ChevronDown } tone="faint" label={ `${ collapsed.has( project.id ) ? `Expand` : `Collapse` } ${ project.path }` } onPress={ () => toggle( project.id ) } /> }
                <IconButton icon={ Columns3 } label={ `Horizons for ${ project.path }` } onPress={ () => router.push( `/horizons/${ project.id }` ) } />
            </View> }
        />
    </Page>
}
