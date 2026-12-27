import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { Columns3, FolderTree, Hash, Pencil, X } from 'lucide-react-native'
import { color_name, filter_families, hex_of, open_families, PALETTE, project_scope, project_tree, subtree_ids, use_family_index, use_project_scope } from '@dolist/app'
import { delete_project, restore_project, update_project } from '@dolist/store'
import { use_projects, use_store, use_tasks } from '@dolist/store/react'
import Button from '../atoms/Button'
import EditCard from '../atoms/EditCard'
import EmptyState from '../atoms/EmptyState'
import Input from '../atoms/Input'
import T from '../atoms/T'
import { FieldLabel, ProjectSheet } from '../molecules/DetailFields'
import FilterBar, { FilterButton } from '../molecules/FilterBar'
import Page, { BODY, Header } from '../molecules/Page'
import TaskList from '../molecules/TaskList'
import { use_filter } from '../../hooks/use_filter'
import { use_task_actions } from '../../hooks/use_task_actions'
import { flush } from '../../modules/dolist'
import { themed, use_theme } from '../../modules/theme'
import { toast } from '../../modules/toast'

const REFUSED = {
    name: `A project needs a name.`,
    cycle: `A project can't go inside itself or its subprojects.`,
    taken: `There's already a project with that name there.`,
    missing: `This project no longer exists.`,
}

const use_styles = themed( c => ( {
    links: { flexDirection: `row`, flexWrap: `wrap`, gap: 8, marginBottom: 14 },
    swatches: { flexDirection: `row`, flexWrap: `wrap`, gap: 10 },
    swatch: { width: 36, height: 36, borderRadius: 18, alignItems: `center`, justifyContent: `center`, borderWidth: 1, borderColor: c.line },
    picked: { borderWidth: 3, borderColor: c.fg },
} ) )

// Rename, recolor, move under another project (never into its own subtree), or delete with Undo.
// Saves only what changed, so a rename here never undoes a move made on another device meanwhile
const ProjectEditor = ( { project, on_done } ) => {

    const c = use_theme()
    const styles = use_styles()
    const store = use_store()
    const router = useRouter()
    const projects = use_projects()
    const tasks = use_tasks()
    const [ initial ] = useState( () => ( { name: project.name, parent_id: project.parent_id || ``, color: project.color || `` } ) )
    const [ name, set_name ] = useState( initial.name )
    const [ color, set_color ] = useState( initial.color )
    const [ parent_id, set_parent_id ] = useState( initial.parent_id )
    const [ picking, set_picking ] = useState( false )
    const [ error, set_error ] = useState( null )

    // Possible parents: everything outside this project's own subtree
    const own = useMemo( () => subtree_ids( projects, project.id ), [ projects, project.id ] )
    const parents = useMemo( () => project_tree( projects ).filter( ( { id } ) => !own.has( id ) ), [ projects, own ] )
    const swatches = [ ...PALETTE, ...hex_of( initial.color ) && !PALETTE.includes( initial.color ) ? [ initial.color ] : [] ]

    // What Delete takes with it, said before the tap
    const subprojects = own.size - 1
    const affected = tasks.filter( task => !task.completed_at && !task.deleted_at && own.has( task.project_id ) ).length

    const save = () => {
        if( name.includes( `/` ) ) return set_error( `Names can't contain "/": that's how #Parent/Child is written.` )
        const changes = {
            ...name.trim() !== initial.name && { name },
            ...parent_id !== initial.parent_id && { parent_id: parent_id || null },
            ...color !== initial.color && { color: color || null },
        }
        const refused = Object.keys( changes ).length ? update_project( store, project.id, changes ) : null
        if( refused ) return set_error( REFUSED[ refused ] )
        on_done()
    }

    const remove = async () => {
        const deleted = delete_project( store, project.id )
        if( router.canGoBack() ) router.back()
        else router.replace( `/projects` )
        const saved = await flush().then( () => true, () => false )
        if( !saved ) return
        const more = deleted.length > 1 ? ` and ${ deleted.length - 1 } subproject${ deleted.length > 2 ? `s` : `` }` : ``
        toast( `Deleted “${ project.name }”${ more }`, { undo: () => restore_project( store, deleted ), duration: 10_000 } )
    }

    return <EditCard error={ error } on_save={ save } on_cancel={ on_done } on_delete={ remove } delete_label="Delete project">
        <FieldLabel>Name</FieldLabel>
        <Input value={ name } label="Name" returnKeyType="done" onSubmitEditing={ save } onChangeText={ value => {
            set_name( value )
            set_error( null )
        } }
        />
        <FieldLabel>Inside</FieldLabel>
        <Button icon={ Hash } label="Inside" style={ { alignSelf: `flex-start` } } onPress={ () => set_picking( true ) }>{ parents.find( ( { id } ) => id === parent_id )?.path.replaceAll( `/`, ` / ` ) ?? `No parent (top level)` }</Button>
        { picking && <ProjectSheet label="Inside" project_id={ parent_id } tree={ parents } none="No parent (top level)" on_close={ () => set_picking( false ) } on_pick={ id => {
            set_parent_id( id || `` )
            set_error( null )
            set_picking( false )
        } }
        /> }
        <FieldLabel>Color</FieldLabel>
        <View style={ styles.swatches }>
            <Pressable style={ [ styles.swatch, !color && styles.picked ] } hitSlop={ 5 } accessibilityRole="button" accessibilityLabel="No color" accessibilityState={ { selected: !color } } onPress={ () => set_color( `` ) }><X size={ 16 } color={ c.muted } /></Pressable>
            { swatches.map( swatch => <Pressable key={ swatch } style={ [ styles.swatch, { backgroundColor: hex_of( swatch ) }, color === swatch && styles.picked ] } hitSlop={ 5 }
                accessibilityRole="button" accessibilityLabel={ color_name( swatch ) } accessibilityState={ { selected: color === swatch } } onPress={ () => set_color( swatch ) }
            /> ) }
        </View>
        { ( subprojects > 0 || affected > 0 ) && <T tone="muted" size={ 14 }>
            Deleting also removes { subprojects > 0 ? `${ subprojects } subproject${ subprojects > 1 ? `s` : `` }` : `no subprojects` }; { affected } open task{ affected === 1 ? `` : `s` } become unfiled.
        </T> }
    </EditCard>
}

/**
 * One project: its open tasks and its subprojects' (cards name the project).
 * Links to its Horizons board and each subproject; Edit renames, moves, recolors or deletes it.
 */
export default function ProjectPage() {

    const styles = use_styles()
    const router = useRouter()
    const { id, q } = useLocalSearchParams()
    const tasks = use_tasks()
    const { today, on_complete, on_open } = use_task_actions()
    const { project, ids, children } = use_project_scope( id )
    const [ editing, set_editing ] = useState( false )
    const filter = use_filter( `project-${ id }`, { link: project && q } ) // a link to a gone project saves nothing
    const index = use_family_index()
    const scoped = useMemo( () => ids ? project_scope( tasks, ids ) : [], [ tasks, ids ] )
    const all = useMemo( () => open_families( index, scoped ), [ index, scoped ] )
    const shown = useMemo( () => filter_families( index, scoped, filter.fn ), [ index, scoped, filter.fn ] )

    if( !project ) return <Page><View style={ BODY }>
        <Header title="Project" back="/projects" />
        <EmptyState icon={ FolderTree } title="Project not found">It may have been deleted.</EmptyState>
    </View></Page>

    const parent = project.path.includes( `/` ) ? project.path.split( `/` ).slice( 0, -1 ).join( ` / ` ) : null

    return <Page>
        <TaskList entries={ shown } index={ index } today={ today } on_complete={ on_complete } on_open={ on_open }
            header={ <>
                <Header title={ project.name } subtitle={ parent && `in ${ parent }` } back="/projects" actions={ <FilterButton filter={ filter } /> } />
                { editing
                    ? <ProjectEditor key={ project.id } project={ project } on_done={ () => set_editing( false ) } />
                    : <View style={ styles.links }>
                        <Button icon={ Pencil } onPress={ () => set_editing( true ) }>Edit</Button>
                        <Button icon={ Columns3 } onPress={ () => router.push( `/horizons/${ project.id }` ) }>Horizons</Button>
                        { children.map( child => <Button key={ child.id } onPress={ () => router.push( `/projects/${ child.id }` ) }>#{ child.name }</Button> ) }
                    </View> }
                <FilterBar filter={ filter } shown={ shown.length } total={ all.length } />
            </> }
            empty={ all.length
                ? <EmptyState icon={ FolderTree } title="Nothing matches">No task in { project.name } fits “{ filter.q }”.</EmptyState>
                : <EmptyState icon={ FolderTree } title={ `Nothing in ${ project.name }` }>Add a task while you're here, or use #{ project.name } anywhere.</EmptyState> }
        />
    </Page>
}
