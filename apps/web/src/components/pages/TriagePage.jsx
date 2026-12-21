import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { ListFilter } from 'lucide-react'
import { use_tasks } from '@dolist/store/react'
import Page from '../atoms/Page'
import EmptyState from '../atoms/EmptyState'
import TaskList from '../molecules/TaskList'
import FilterBar, { FilterButton } from '../molecules/FilterBar'
import { use_task_actions } from '../../hooks/use_task_actions'
import { use_filter } from '../../hooks/use_filter'
import { open_families, triage_tasks } from '../../modules/selectors'
import { use_family_index } from '../../hooks/use_family_index'

// Default: nothing dated yet (projects welcome). Was the "No date" + "No deadline" toggles; add !has:project for "No project"
export const TRIAGE_QUERY = `!has:due !has:deadline`

// Links from the old toggles (?no_date=1&no_project=0) become the matching query, once
const LEGACY = [ [ `no_date`, `!has:due` ], [ `no_deadline`, `!has:deadline` ], [ `no_project`, `!has:project` ] ]
const legacy_query = params => LEGACY.some( ( [ key ] ) => params.has( key ) )
    ? LEGACY.filter( ( [ key ] ) => params.has( key ) ? params.get( key ) === `1` : key !== `no_project` ).map( ( [ , term ] ) => term ).join( ` ` )
    : null

/**
 * Triage: open tasks through a shorthand filter that starts at TRIAGE_QUERY. Edits are saved to the account (synced pref); Reset returns to the default.
 */
export default function TriagePage() {

    const tasks = use_tasks()
    const index = use_family_index()
    const { today, on_complete, on_open } = use_task_actions()
    const filter = use_filter( TRIAGE_QUERY, { save: `triage` } )

    const [ params, set_params ] = useSearchParams()
    useEffect( () => {
        const query = legacy_query( params )
        if( query === null ) return
        const next = new URLSearchParams( params )
        LEGACY.forEach( ( [ key ] ) => next.delete( key ) )
        if( !next.has( `q` ) ) next.set( `q`, query ) // an explicit ?q= wins; the default is adopted too, over any saved filter
        set_params( next, { replace: true } )
    }, [ params, set_params ] )
    const shown = useMemo( () => triage_tasks( index, tasks, filter.fn ), [ index, tasks, filter.fn ] )
    const total = useMemo( () => open_families( index, tasks ).length, [ index, tasks ] )

    return <Page title="Triage" actions={ <FilterButton filter={ filter } /> }>
        <FilterBar filter={ filter } shown={ shown.length } total={ total } />
        <TaskList entries={ shown } index={ index } today={ today } on_complete={ on_complete } on_open={ on_open } empty={
            <EmptyState icon={ ListFilter } title="Nothing to triage">Undated tasks land here. Edit the filter above to widen the view.</EmptyState>
        }
        />
    </Page>
}
