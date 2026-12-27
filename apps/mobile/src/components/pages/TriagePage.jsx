import { useMemo } from 'react'
import { useLocalSearchParams } from 'expo-router'
import { ListFilter } from 'lucide-react-native'
import { open_families, TRIAGE_QUERY, triage_tasks, use_family_index } from '@dolist/app'
import { use_tasks } from '@dolist/store/react'
import EmptyState from '../atoms/EmptyState'
import FilterBar, { FilterButton } from '../molecules/FilterBar'
import Page, { Header } from '../molecules/Page'
import TaskList from '../molecules/TaskList'
import { use_filter } from '../../hooks/use_filter'
import { use_task_actions } from '../../hooks/use_task_actions'

/**
 * Triage: open tasks through a shorthand filter that starts at TRIAGE_QUERY. Edits are saved to the account; Reset returns to the default.
 */
export default function TriagePage() {

    const tasks = use_tasks()
    const index = use_family_index()
    const { q } = useLocalSearchParams()
    const { today, on_complete, on_open } = use_task_actions()
    const filter = use_filter( `triage`, { fallback: TRIAGE_QUERY, link: q } )
    const shown = useMemo( () => triage_tasks( index, tasks, filter.fn ), [ index, tasks, filter.fn ] )
    const total = useMemo( () => open_families( index, tasks ).length, [ index, tasks ] )

    return <Page>
        <TaskList entries={ shown } index={ index } today={ today } on_complete={ on_complete } on_open={ on_open }
            header={ <>
                <Header title="Triage" actions={ <FilterButton filter={ filter } /> } />
                <FilterBar filter={ filter } shown={ shown.length } total={ total } />
            </> }
            empty={ <EmptyState icon={ ListFilter } title="Nothing to triage">Undated tasks land here. Edit the filter above to widen the view.</EmptyState> }
        />
    </Page>
}
