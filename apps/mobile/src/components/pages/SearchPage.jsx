import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocalSearchParams, usePathname } from 'expo-router'
import { Search } from 'lucide-react-native'
import { flat_entry } from '@dolist/core'
import { use_family_index } from '@dolist/app'
import { use_tasks } from '@dolist/store/react'
import EmptyState from '../atoms/EmptyState'
import FilterBar from '../molecules/FilterBar'
import Page, { Header } from '../molecules/Page'
import TaskList from '../molecules/TaskList'
import { use_filter } from '../../hooks/use_filter'
import { use_task_actions } from '../../hooks/use_task_actions'

/**
 * Search = the filter bar, always open, over every open task (subtasks too): `#work by fri`, `tomorrow p2`, `!has:deadline`;
 * other words search title + notes. The last search is saved to the account.
 */
export default function SearchPage() {

    const tasks = use_tasks()
    const index = use_family_index()
    const { q: link } = useLocalSearchParams()
    const { today, on_complete, on_open } = use_task_actions()
    const filter = use_filter( `search`, { link, always_open: true } )
    const { settled, q } = filter

    // Each visit starts typing, the last search selected. Back from a task or project you opened here isn't a visit
    const path = usePathname()
    const last_path = useRef( path )
    const [ visit, set_visit ] = useState( 0 )
    useEffect( () => {
        if( path === `/search` && path !== last_path.current && !/^\/(task|projects)\/./.test( last_path.current ) ) set_visit( count => count + 1 )
        last_path.current = path
    }, [ path ] )

    // Completed ones live in Completed. Each match on its own: subtasks carry a breadcrumb to their parent
    const results = useMemo( () => settled.empty ? [] : tasks.filter( task => !task.completed_at && !task.deleted_at && settled.fn( task ) ).map( task => flat_entry( index, task ) ), [ tasks, settled, index ] )

    return <Page>
        <TaskList entries={ results } index={ index } today={ today } on_complete={ on_complete } on_open={ on_open }
            header={ <>
                <Header title="Search" />
                <FilterBar key={ visit } filter={ filter } always_open label="Search" placeholder={ `Search… try "#work by next week"` } returnKeyType="search" />
            </> }
            empty={ settled.empty ? null : <EmptyState icon={ Search } title="No matches">Nothing found for “{ q }”.</EmptyState> }
        />
    </Page>
}
