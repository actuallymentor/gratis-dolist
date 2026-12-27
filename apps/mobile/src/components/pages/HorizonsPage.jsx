import { useCallback, useEffect, useMemo, useState } from 'react'
import { FlatList, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ListFilter } from 'lucide-react-native'
import { plain_text } from '@dolist/core'
import { use_board } from '@dolist/app'
import IconButton from '../atoms/IconButton'
import Sheet, { SheetItem } from '../atoms/Sheet'
import T from '../atoms/T'
import FamilyCard, { FamilyIndex } from '../molecules/FamilyCard'
import FilterBar, { FilterButton } from '../molecules/FilterBar'
import Page, { BODY, Header } from '../molecules/Page'
import SortButton from '../molecules/SortButton'
import { use_filter } from '../../hooks/use_filter'
import { use_sort } from '../../hooks/use_sort'
import { use_task_actions } from '../../hooks/use_task_actions'
import { themed } from '../../modules/theme'
import { toast } from '../../modules/toast'

const use_styles = themed( c => ( {
    lane: { flexDirection: `row`, alignItems: `center`, gap: 4, minHeight: 46 },
    panel: { backgroundColor: c.sunk, paddingHorizontal: 9 },
    first: { borderTopLeftRadius: c.radius, borderTopRightRadius: c.radius, paddingLeft: 13 },
    last: { borderBottomLeftRadius: c.radius, borderBottomRightRadius: c.radius, paddingBottom: 9, marginBottom: 14 },
    link: { textDecorationLine: `underline` },
} ) )

// Each lane keeps its own saved filter (`filter-horizons-<lane id>`, synced). The lanes are fixed, so are these hooks
const use_lane_filters = () => ( {
    today: use_filter( `horizons-today` ),
    week: use_filter( `horizons-week` ),
    month: use_filter( `horizons-month` ),
    quarter: use_filter( `horizons-quarter` ),
    outside: use_filter( `horizons-outside` ),
} )

/**
 * Horizons: rolling lanes one under the other, each family once by its soonest open member's date.
 * /horizons/<project id> scopes the board to a project and its subprojects; the board filter narrows it, a lane's own
 * filter narrows that lane. The card's Move button reschedules it into another lane.
 */
export default function HorizonsPage() {

    const styles = use_styles()
    const router = useRouter()
    const { project_id, q } = useLocalSearchParams()
    const { today, on_complete, on_open } = use_task_actions()

    // Both synced: the last sort and filter set on any device apply to every Horizons board
    const [ sort, set_sort ] = use_sort( `horizons` )
    const filter = use_filter( `horizons`, { link: q } )
    const lane_filters = use_lane_filters()

    const { project, index, scoped, filtered, board, entry_for, narrow, lane_fns, verdict_for, try_move } = use_board( { project_id, fn: filter.fn, sort, today, notify: toast } )

    // A drop's message says when the target lane's filter hides the card
    const active_fns = Object.fromEntries( Object.entries( lane_filters ).map( ( [ id, { settled } ] ) => [ id, settled.empty ? null : settled.fn ] ) )
    useEffect( () => {
        lane_fns.current = active_fns
    } )

    // The board as flat rows (lane header, its cards, or why it's empty), so only what's on screen renders
    const { today: fn_today, week, month, quarter, outside } = active_fns
    const rows = useMemo( () => board.flatMap( lane => {
        const fn = { today: fn_today, week, month, quarter, outside }[ lane.id ]
        const { entries, cards } = fn ? narrow( lane.tasks, fn ) : { entries: lane.tasks, cards: lane.tasks.length }
        const cards_or_empty = entries.length
            ? entries.map( ( entry, position ) => ( { key: `${ lane.id }:${ entry.task.id }`, entry, last: position === entries.length - 1 } ) )
            : [ { key: `${ lane.id }:empty`, empty: lane.tasks.length ? `Nothing here matches this lane's filter.` : `Nothing here.`, last: true } ]
        return [ { key: lane.id, lane, count: entries.length, cards }, ...cards_or_empty ]
    } ), [ board, narrow, fn_today, week, month, quarter, outside ] )

    // Move holds an id, read live at use (see use_board)
    const [ moving_id, set_moving ] = useState( null )
    const moving = moving_id && entry_for( moving_id )
    const on_move = useCallback( task => set_moving( task.id ), [] )

    const render = ( { item: { lane, count, cards, entry, empty, last } } ) => {
        if( lane ) {
            const lane_filter = lane_filters[ lane.id ]
            const terms = lane_filter.search.empty ? 0 : lane_filter.search.terms
            return <View style={ [ styles.panel, styles.first ] }>
                <View style={ styles.lane }>
                    <T head size={ 16 } weight={ 600 } accessibilityRole="header">{ lane.name }</T>
                    <IconButton icon={ ListFilter } size={ 16 } tone="faint" active={ lane_filter.open || terms > 0 } label={ terms ? `Filter ${ lane.name }, ${ terms } active` : `Filter ${ lane.name }` } onPress={ () => {
                        lane_filter.commit()
                        lane_filter.set_open( !lane_filter.open )
                    } }
                    />
                    <T tone="faint" weight={ 500 } accessibilityLabel={ `${ count } tasks` } style={ { marginLeft: `auto`, paddingRight: 6 } }>{ count }</T>
                </View>
                <FilterBar filter={ lane_filter } shown={ cards } total={ lane.tasks.length } compact label={ `Filter ${ lane.name }` } placeholder="Filter lane… try !#ref" />
            </View>
        }
        return <View style={ [ styles.panel, { paddingBottom: 7 }, last && styles.last ] }>
            { entry
                ? <FamilyCard entry={ entry } today={ today } on_complete={ on_complete } on_open={ on_open } on_move={ on_move } />
                : <T tone="faint" size={ 14 } style={ { padding: 4 } }>{ empty }</T> }
        </View>
    }

    const link = ( words, on_press ) => <T tone="muted" size={ 15 } accessibilityRole="link" style={ styles.link } onPress={ on_press }>{ words }</T>
    const header = <>
        <Header title={ project ? `Horizons · ${ project.name }` : `Horizons` } back={ project_id && `/horizons` } actions={ <><SortButton sort={ sort } on_sort={ set_sort } /><FilterButton filter={ filter } /></> } />
        { project && <T tone="muted" size={ 15 } style={ { marginBottom: 12 } }>{ project.path.replaceAll( `/`, ` / ` ) } and its subprojects · { link( `Task list`, () => router.push( `/projects/${ project.id }` ) ) }</T> }
        { project_id && !project && <T tone="muted" size={ 15 } style={ { marginBottom: 12 } }>That project no longer exists.</T> }
        <FilterBar filter={ filter } shown={ filtered.length } total={ scoped.length } />
        { scoped.length > 0 && !filtered.length && <T tone="muted" size={ 15 } style={ { marginBottom: 12 } }>Nothing on the board matches “{ filter.q }”. { link( `Clear filter`, () => {
            filter.set_q( filter.fallback )
            filter.commit()
        } ) }</T> }
    </>

    return <Page>
        <FamilyIndex.Provider value={ index }>
            <FlatList data={ rows } renderItem={ render } keyExtractor={ ( { key } ) => key } ListHeaderComponent={ header } contentContainerStyle={ BODY } keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" />
        </FamilyIndex.Provider>

        { moving && <Sheet label={ `Move ${ plain_text( moving.task.title ) }` } title={ `Move “${ plain_text( moving.cause?.title || moving.task.title ) }” to…` } on_close={ () => set_moving( null ) }>
            { board.map( lane => {
                const verdict = verdict_for( moving, lane )
                return <SheetItem key={ lane.id } disabled={ !!verdict.refused } note={ verdict.refused ? verdict.reason : undefined } note_tone="bad" on_press={ () => {
                    if( verdict.refused ) return
                    try_move( moving, lane )
                    set_moving( null )
                } }
                >{ lane.name }</SheetItem>
            } ) }
        </Sheet> }
    </Page>
}
