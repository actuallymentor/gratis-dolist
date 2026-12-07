import { useMemo } from 'react'
import { Search } from 'lucide-react'
import { use_tasks } from '@dolist/store/react'
import Page from '../atoms/Page'
import EmptyState from '../atoms/EmptyState'
import TaskList from '../molecules/TaskList'
import FilterBar from '../molecules/FilterBar'
import { use_task_actions } from '../../hooks/use_task_actions'
import { use_filter } from '../../hooks/use_filter'

/**
 * Search = the filter bar, always open, over every open task (subtasks too): `#work by fri`, `tomorrow p2`, `!has:deadline`;
 * other words search title + notes. The query lives in the URL (?q=): shareable, survives reloads.
 */
export default function SearchPage() {

    const tasks = use_tasks()
    const { today, on_complete, on_open } = use_task_actions()
    const filter = use_filter()
    const { search, q, fn } = filter

    // Completed ones live in Completed (with Reopen)
    const results = useMemo( () => search.empty ? [] : tasks.filter( task => !task.completed_at && !task.deleted_at && fn( task ) ), [ tasks, search.empty, fn ] )

    return <Page title="Search">
        <FilterBar filter={ filter } always_open label="Search" placeholder={ `Search… try "#work by next week" or "!has:deadline p1"` } enterKeyHint="search" />
        { !search.empty && <TaskList tasks={ results } today={ today } on_complete={ on_complete } on_open={ on_open } empty={
            <EmptyState icon={ Search } title="No matches">Nothing found for “{ q }”.</EmptyState>
        }
        /> }
    </Page>
}
