import { useMemo } from 'react'
import { ListFilter } from 'lucide-react'
import { use_tasks } from '@dolist/store/react'
import Page from '../atoms/Page'
import EmptyState from '../atoms/EmptyState'
import TaskList from '../molecules/TaskList'
import FilterBar, { FilterButton } from '../molecules/FilterBar'
import { use_task_actions } from '../../hooks/use_task_actions'
import { use_filter } from '../../hooks/use_filter'
import { open_tasks, triage_tasks } from '../../modules/selectors'

// Default: nothing dated yet (projects welcome). Was the "No date" + "No deadline" toggles; add !has:project for "No project"
export const TRIAGE_QUERY = `!has:due !has:deadline`

/**
 * Triage: open tasks through a shorthand filter that starts at TRIAGE_QUERY. Edits live in the URL (?q=); Reset returns to the default.
 */
export default function TriagePage() {

    const tasks = use_tasks()
    const { today, on_complete, on_open } = use_task_actions()
    const filter = use_filter( TRIAGE_QUERY )
    const shown = useMemo( () => triage_tasks( tasks, filter.search.fn ), [ tasks, filter.search ] )
    const total = useMemo( () => open_tasks( tasks ).length, [ tasks ] )

    return <Page title="Triage" actions={ <FilterButton filter={ filter } /> }>
        <FilterBar filter={ filter } shown={ shown.length } total={ total } />
        <TaskList tasks={ shown } today={ today } on_complete={ on_complete } on_open={ on_open } empty={
            <EmptyState icon={ ListFilter } title="Nothing to triage">Undated tasks land here. Edit the filter above to widen the view.</EmptyState>
        }
        />
    </Page>
}
