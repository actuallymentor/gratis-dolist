import { useMemo } from 'react'
import { Search } from 'lucide-react'
import { flat_entry } from '@dolist/core'
import { use_tasks } from '@dolist/store/react'
import Page from '../atoms/Page'
import EmptyState from '../atoms/EmptyState'
import TaskList from '../molecules/TaskList'
import FilterBar from '../molecules/FilterBar'
import { use_task_actions } from '../../hooks/use_task_actions'
import { use_filter } from '../../hooks/use_filter'
import { use_family_index } from '../../hooks/use_family_index'

/**
 * Search = the filter bar, always open, over every open task (subtasks too): `#work by fri`, `tomorrow p2`, `!has:deadline`;
 * other words search title + notes. The last search is saved to the account (synced pref); a ?q= link is adopted into it.
 */
export default function SearchPage() {

    const tasks = use_tasks()
    const { today, on_complete, on_open } = use_task_actions()
    const filter = use_filter( ``, { save: `search` } ) // the last search, synced
    const { settled, q } = filter

    // Completed ones live in Completed (with Reopen). Each match on its own: subtasks carry a breadcrumb to their parent
    const index = use_family_index()
    const results = useMemo( () => settled.empty ? [] : tasks.filter( task => !task.completed_at && !task.deleted_at && settled.fn( task ) ).map( task => flat_entry( index, task ) ), [ tasks, settled, index ] )

    return <Page title="Search">
        <FilterBar filter={ filter } always_open label="Search" placeholder={ `Search… try "#work by next week" or "!has:deadline p1"` } enterKeyHint="search" />
        { !settled.empty && <TaskList entries={ results } index={ index } today={ today } on_complete={ on_complete } on_open={ on_open } empty={
            <EmptyState icon={ Search } title="No matches">Nothing found for “{ q }”.</EmptyState>
        }
        /> }
    </Page>
}
