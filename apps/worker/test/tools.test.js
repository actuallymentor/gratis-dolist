import { beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { add_label, add_project, add_task, create_dolist_store, get_task, set_pref } from '@dolist/store'
import { add_days, today_iso } from '@dolist/core'
import { TOOLS, ToolError, context_of } from '../src/tools.js'

// The MCP tools on a real store, called the way the Sync object does it, input checked by their own schemas

const TODAY = today_iso( new Date(), `Europe/Amsterdam` )
let store
const use = ( name, input = {} ) => {
    const fields = z.object( TOOLS[ name ].input ).parse( input )
    return JSON.parse( JSON.stringify( TOOLS[ name ].run( store, fields, context_of( store, fields, `https://dolist.example` ) ) ) )
}
const project_id = path => use( `list_projects` ).projects.find( project => project.path === path ).id
const titles = ( { tasks } ) => tasks.map( ( { title } ) => title )
const lanes = reply => Object.fromEntries( reply.lanes.map( lane => [ lane.lane, titles( lane ) ] ) )

beforeEach( () => {
    ( { store } = create_dolist_store( { persist: false } ) )
    set_pref( store, `timezone`, `Europe/Amsterdam` )
} )

describe( `reading`, () => {

    it( `reads Triage as the user set it, subtasks folded in`, () => {
        const parent = add_task( store, { title: `Trip` } )
        add_task( store, { title: `Book hotel`, parent_id: parent } )
        add_task( store, { title: `Dated`, scheduled: TODAY } )
        const reply = use( `get_triage` )
        expect( reply ).toMatchObject( { today: TODAY, timezone: `Europe/Amsterdam`, filter: `!has:due !has:deadline`, total: 1 } )
        expect( reply.tasks[ 0 ] ).toMatchObject( { title: `Trip`, subtasks: [ { title: `Book hotel` } ], url: `https://dolist.example/triage?task=${ parent }` } )

        set_pref( store, `filter-triage`, `` )
        expect( titles( use( `get_triage` ) ) ).toEqual( [ `Dated`, `Trip` ] )
    } )

    it( `reads Horizons by lane, with what the user's filters hide left out and counted`, () => {
        const work = add_project( store, `Work` )
        add_task( store, { title: `Late`, scheduled: add_days( TODAY, -3 ) } )
        add_task( store, { title: `Soon`, deadline: add_days( TODAY, 3 ), project_id: work } )
        add_task( store, { title: `Month`, scheduled: add_days( TODAY, 20 ) } )
        add_task( store, { title: `Quarter`, scheduled: add_days( TODAY, 60 ) } )
        add_task( store, { title: `Far`, scheduled: add_days( TODAY, 400 ) } )
        add_task( store, { title: `Undated` } )
        expect( lanes( use( `get_horizons` ) ) ).toEqual( { today: [ `Late` ], week: [ `Soon` ], month: [ `Month` ], quarter: [ `Quarter` ], someday: [ `Far`, `Undated` ] } )
        expect( lanes( use( `get_horizons`, { project: `work`, lane: `week` } ) ) ).toEqual( { week: [ `Soon` ] } )

        set_pref( store, `filter-horizons`, `!#work` )
        set_pref( store, `filter-horizons-outside`, `has:due` )
        const filtered = use( `get_horizons` )
        expect( filtered ).toMatchObject( { filter: `!#work`, hidden_by_filter: 1 } )
        expect( lanes( filtered ) ).toMatchObject( { week: [], someday: [ `Far` ] } )
        expect( filtered.lanes.at( -1 ) ).toMatchObject( { filter: `has:due`, hidden_by_filter: 1 } )
        expect( lanes( use( `get_horizons`, { include_hidden: true } ) ) ).toMatchObject( { week: [ `Soon` ], someday: [ `Far`, `Undated` ] } )
    } )

    it( `reads filtered lanes like the board: in card order, each task once, hidden = cards with nothing left`, () => {
        const trip = add_task( store, { title: `Trip`, scheduled: TODAY, priority: 1 } )
        add_task( store, { title: `Tent`, parent_id: trip, labels: [ `x` ], priority: 4 } )
        add_task( store, { title: `Stove`, parent_id: trip, labels: [ `x` ], priority: 4 } )
        add_task( store, { title: `Other`, scheduled: TODAY, labels: [ `x` ], priority: 3 } )
        const hidden = add_task( store, { title: `Middle`, parent_id: trip, labels: [ `no` ] } )
        add_task( store, { title: `Deep`, parent_id: hidden, scheduled: add_days( TODAY, 20 ), labels: [ `x` ] } )

        set_pref( store, `filter-horizons`, `!@no` )
        set_pref( store, `filter-horizons-today`, `@x` )
        const { lanes: [ today, , month ] } = use( `get_horizons` )
        expect( titles( today ).sort() ).toEqual( [ `Other`, `Stove`, `Tent` ] )
        expect( titles( today ).at( -1 ) ).toBe( `Other` )
        expect( today.hidden_by_filter ).toBe( 0 )
        expect( titles( month ) ).toEqual( [ `Deep` ] )

        set_pref( store, `filter-horizons`, `@x` )
        expect( use( `get_horizons` ).hidden_by_filter ).toBe( 0 )
    } )

    it( `reads projects with their subprojects, by path, name or id`, () => {
        const work = add_project( store, `Work` )
        const clients = add_project( store, { name: `Clients`, parent_id: work } )
        add_project( store, `Home` )
        add_project( store, { name: `Clients`, parent_id: add_project( store, `Old` ) } )
        add_task( store, { title: `Invoice`, project_id: clients } )
        expect( use( `list_projects` ).projects.map( ( { path, open_tasks } ) => [ path, open_tasks ] ) ).toEqual( [ [ `Home`, 0 ], [ `Old`, 0 ], [ `Old/Clients`, 0 ], [ `Work`, 0 ], [ `Work/Clients`, 1 ] ] )
        for( const project of [ `Work`, `#work/clients`, work ] ) expect( titles( use( `get_project`, { project } ) ) ).toEqual( [ `Invoice` ] )
        expect( use( `get_project`, { project: `Work` } ).subprojects ).toMatchObject( [ { path: `Work/Clients` } ] )
        expect( () => use( `get_project`, { project: `Clients` } ) ).toThrow( /Several projects.*Old\/Clients, Work\/Clients/ )
        expect( () => use( `search_tasks`, { query: `!#Clients` } ) ).toThrow( /Several projects/ )
        expect( titles( use( `search_tasks`, { query: `#Work/Clients` } ) ) ).toEqual( [ `Invoice` ] )
        expect( use( `get_project`, { project: `#"Work"` } ).total ).toBe( 1 )
        expect( use( `search_tasks`, { query: `INC-2020-01-01` } ).total ).toBe( 0 )

        // Names as loosely as the app's filters read them
        add_task( store, { title: `Desk`, project_id: add_project( store, `Home Office` ) } )
        for( const query of [ `#home-office`, `#Home_Office`, `#"home office"` ] ) expect( titles( use( `search_tasks`, { query } ) ), query ).toEqual( [ `Desk` ] )
        expect( titles( use( `search_tasks`, { query: `#home-office, desk` } ) ) ).toEqual( [ `Desk` ] )
        expect( use( `get_project`, { project: `home-office` } ).total ).toBe( 1 )
        expect( () => use( `get_project`, { project: `Nope` } ) ).toThrow( ToolError )
    } )

    it( `searches with the app's filters, and names what doesn't exist`, () => {
        add_task( store, { title: `Call dentist`, labels: [ `phone` ], priority: 1 } )
        add_task( store, { title: `Buy bread`, notes: `x`.repeat( 1000 ), completed_at: Date.now() } )
        expect( titles( use( `search_tasks`, { query: `@phone p1` } ) ) ).toEqual( [ `Call dentist` ] )
        expect( titles( use( `search_tasks` ) ) ).toEqual( [ `Call dentist` ] )
        const [ bread ] = use( `search_tasks`, { query: `bread`, status: `completed` } ).tasks
        expect( bread.notes ).toHaveLength( 301 )
        expect( bread.notes_shortened ).toBe( true )
        expect( use( `get_task`, { id: bread.id } ).task.notes ).toHaveLength( 1000 )
        for( const query of [ `#nope`, `!#nope`, `phone or @nope`, `(p1`, `2020-01-01` ] ) expect( () => use( `search_tasks`, { query } ), query ).toThrow( ToolError )
        add_task( store, { title: `Plan friday drinks #1` } )
        expect( titles( use( `search_tasks`, { query: `"friday drinks #1"` } ) ) ).toEqual( [ `Plan friday drinks #1` ] )
        for( const [ , example ] of TOOLS.search_tasks.description.match( /Examples: (.*?)\. A/ )[ 1 ].matchAll( /"(.*?)"/g ) ) {
            add_project( store, `Work` )
            add_task( store, { title: `x`, labels: [ `errands` ] } )
            expect( () => use( `search_tasks`, { query: example } ), example ).not.toThrow()
        }
        expect( use( `list_labels` ).labels ).toContainEqual( { name: `phone`, open_tasks: 1 } )
    } )

    it( `pages through long lists`, () => {
        for( let n = 0; n < 5; n++ ) add_task( store, { title: `T${ n }` } )
        const first = use( `search_tasks`, { limit: 2, sort: `title` } )
        expect( first ).toMatchObject( { total: 5, next_offset: 2 } )
        const last = use( `search_tasks`, { limit: 2, sort: `title`, offset: 4 } )
        expect( titles( last ) ).toEqual( [ `T4` ] )
        expect( last ).not.toHaveProperty( `next_offset` )
    } )

    it( `has today where the user is`, () => {
        for( const timezone of [ `Pacific/Kiritimati`, `Pacific/Pago_Pago` ] ) expect( use( `get_triage`, { timezone } ).today ).toBe( today_iso( new Date(), timezone ) )
        expect( () => use( `get_triage`, { timezone: `Mars/Base` } ) ).toThrow( /IANA/ )
        for( const saved of [ ``, `Mars/Base` ] ) {
            set_pref( store, `timezone`, saved )
            expect( use( `get_triage` ).timezone ).toBe( `UTC` )
        }
    } )
} )

describe( `changing`, () => {

    it( `adds a task with everything on it`, () => {
        add_project( store, `Work` )
        const { task } = use( `add_task`, { title: `Report  tomorrow`, notes: `n`, project: `work`, labels: [ `Deep` ], priority: 2, scheduled: `2027-03-01`, time: `09:30`, deadline: `2027-03-05`, repeats: `every month` } )
        expect( task ).toMatchObject( { title: `Report tomorrow`, project: `Work`, labels: [ `Deep` ], priority: 2, scheduled: `2027-03-01`, time: `09:30`, deadline: `2027-03-05`, repeats: `every month` } )
        const { task: sub } = use( `add_task`, { title: `Outline`, parent_id: task.id } )
        expect( sub ).toMatchObject( { parent_id: task.id, project: `Work` } )
    } )

    it( `changes only what's passed; null clears, a date takes its time along`, () => {
        const { task: { id } } = use( `add_task`, { title: `A`, notes: `keep`, scheduled: `2027-03-01`, time: `10:00`, labels: [ `x` ] } )
        expect( use( `update_task`, { id, priority: 1, labels: [ `y` ] } ).task ).toMatchObject( { title: `A`, notes: `keep`, time: `10:00`, priority: 1, labels: [ `y` ] } )
        const { task } = use( `update_task`, { id, scheduled: null } )
        expect( task ).not.toHaveProperty( `scheduled` )
        expect( task ).not.toHaveProperty( `time` )
    } )

    it( `refuses what can't be, and then changes nothing`, () => {
        const { task: { id } } = use( `add_task`, { title: `A` } )
        const { task: { id: sub } } = use( `add_task`, { title: `B`, parent_id: id } )
        const before = JSON.stringify( store.getTables() )
        for( const wrong of [
            { scheduled: `2027-02-30` }, { scheduled: `tomorrow` }, { time: `10:00` }, { scheduled: `2027-01-01`, time: `25:00` }, { repeats: `now and then` }, { repeats: `every day at 09:00` }, { repeats: `every mon p1` }, { repeats: `every 0 days` }, { repeats: `at 09:00 every day` }, { repeats: `every day every week` }, { repeats: `constructor` }, { scheduled: `` },
            { project: `Nope` }, { parent_id: sub }, { parent_id: id }, { title: ` ` },
        ] ) expect( () => use( `update_task`, { id, ...wrong } ), JSON.stringify( wrong ) ).toThrow( ToolError )
        store.setCell( `tasks`, id, `notes`, `n`.repeat( 1000 ) )
        const [ { notes } ] = use( `search_tasks` ).tasks
        expect( () => use( `update_task`, { id, notes: `${ notes } more` } ) ).toThrow( /get_task/ )
        store.setCell( `tasks`, id, `notes`, `` )
        store.delCell( `tasks`, id, `notes` )
        expect( () => use( `update_task`, { id: `guess`, title: `x` } ) ).toThrow( /search_tasks/ )
        expect( JSON.stringify( store.getTables() ) ).toBe( before )
    } )

    it( `completes, reopens, deletes and restores`, () => {
        const { task: { id } } = use( `add_task`, { title: `A` } )
        expect( use( `complete_task`, { id } ).task.completed ).toMatch( new RegExp( `^${ TODAY } ` ) )
        expect( titles( use( `list_completed`, { since: TODAY } ) ) ).toEqual( [ `A` ] )
        expect( titles( use( `list_completed`, { since: add_days( TODAY, 1 ) } ) ) ).toEqual( [] )
        expect( () => use( `complete_task`, { id } ) ).toThrow( /Already/ )
        expect( use( `reopen_task`, { id } ).task ).not.toHaveProperty( `completed` )
        expect( () => use( `reopen_task`, { id } ) ).toThrow( /isn't completed/ )
        use( `delete_task`, { id } )
        expect( use( `search_tasks`, { status: `all` } ).total ).toBe( 0 )
        expect( titles( use( `search_tasks`, { status: `deleted` } ) ) ).toEqual( [ `A` ] )
        expect( () => use( `update_task`, { id, title: `x` } ) ).toThrow( /restore_task/ )
        expect( use( `restore_task`, { id } ).task.title ).toBe( `A` )
    } )

    it( `moves a repeating task on, and back`, () => {
        const { task } = use( `add_task`, { title: `Water`, repeats: `every day` } )
        expect( task.scheduled ).toBe( TODAY )
        expect( () => use( `update_task`, { id: task.id, repeats: `` } ) ).toThrow( ToolError )
        expect( use( `complete_task`, { id: task.id } ) ).toMatchObject( { occurrence: TODAY, task: { scheduled: add_days( TODAY, 1 ) } } )
        expect( use( `get_task`, { id: task.id } ).task.done_before ).toMatchObject( [ { occurrence: TODAY } ] )
        expect( use( `reopen_task`, { id: task.id } ).task.scheduled ).toBe( TODAY )
        expect( use( `update_task`, { id: task.id, repeats: null } ).task ).not.toHaveProperty( `repeats` )
    } )

    it( `reads the ways to say a repeat, and skips only what repeats`, () => {
        for( const repeats of [ `Every day`, `daily`, `weekly`, `2 weeks`, `every mon, thu`, `every 3rd fri`, `every! week`, `every 2 weeks`, `every month`, `every  Mon` ] )
            expect( use( `add_task`, { title: `R`, repeats } ).task, repeats ).toHaveProperty( `scheduled` )
        const id = add_task( store, { title: `Imported`, recur: { raw: `every blue moon`, unparsed: true } } )
        expect( () => use( `complete_task`, { id, skip: true } ) ).toThrow( /repeats/ )
    } )

    it( `moves a series only when asked: the same repeat sent along with another change keeps its day`, () => {
        const { task: { id } } = use( `add_task`, { title: `Rent`, scheduled: `2027-01-31`, repeats: `every month` } )
        use( `complete_task`, { id } )
        use( `update_task`, { id, priority: 1, scheduled: `2027-02-28`, deadline: `2027-03-02`, repeats: `every month` } )
        use( `complete_task`, { id } )
        expect( use( `get_task`, { id } ).task.scheduled ).toBe( `2027-03-31` )
        use( `update_task`, { id, scheduled: `2027-04-10`, repeats: `every month` } )
        use( `complete_task`, { id } )
        expect( use( `get_task`, { id } ).task.scheduled ).toBe( `2027-05-10` )
    } )

    it( `completes the date that was meant, once`, () => {
        const { task: { id } } = use( `add_task`, { title: `Pill`, repeats: `every day` } )
        use( `complete_task`, { id, occurrence: TODAY } )
        expect( () => use( `complete_task`, { id, occurrence: TODAY } ) ).toThrow( /already/ )
        expect( () => use( `complete_task`, { id, occurrence: add_days( TODAY, 9 ) } ) ).toThrow( /not/ )
        expect( use( `get_task`, { id } ).task.scheduled ).toBe( add_days( TODAY, 1 ) )

        // Put back on a day that's done: the reply names the one that can be completed
        use( `update_task`, { id, scheduled: TODAY } )
        expect( () => use( `complete_task`, { id, occurrence: TODAY } ) ).toThrow( add_days( TODAY, 1 ) )
        expect( use( `complete_task`, { id, occurrence: add_days( TODAY, 1 ) } ).occurrence ).toBe( add_days( TODAY, 1 ) )

        // Years behind
        const { task: { id: old } } = use( `add_task`, { title: `Old`, scheduled: `1980-01-01`, repeats: `every day` } )
        expect( use( `complete_task`, { id: old } ).task.scheduled ).toBe( TODAY )
    } )

    it( `moves a series that only had a deadline`, () => {
        const { task: { id } } = use( `add_task`, { title: `Tax`, deadline: `2027-01-31`, repeats: `every month` } )
        use( `update_task`, { id, scheduled: `2027-02-10`, repeats: `every month` } )
        expect( use( `complete_task`, { id } ).task.scheduled ).toBe( `2027-03-10` )
    } )

    it( `reopening a repeat leaves a subtask alone that moved elsewhere`, () => {
        const { task: { id } } = use( `add_task`, { title: `Review`, repeats: `every day` } )
        const { task: { id: step } } = use( `add_task`, { title: `Step`, parent_id: id, notes: `n`, labels: [ `x` ] } )
        expect( use( `search_tasks`, { query: `review` } ).total ).toBe( 1 )
        expect( use( `get_task`, { id } ).task.subtasks ).toMatchObject( [ { id: step, has_notes: true, labels: [ `x` ] } ] )
        use( `complete_task`, { id: step } )
        use( `complete_task`, { id } )
        use( `update_task`, { id: step, parent_id: null } )
        use( `reopen_task`, { id } )
        expect( use( `get_task`, { id: step } ).task ).not.toHaveProperty( `completed` )
    } )

    it( `leaves a time without a date alone, as old tasks have them`, () => {
        const id = add_task( store, { title: `Old`, time: `09:00` } )
        expect( use( `update_task`, { id, priority: 1 } ).task.time ).toBe( `09:00` )
    } )

    it( `keeps a task's project when it's nested`, () => {
        add_project( store, `Home` )
        const { task: { id: parent_id } } = use( `add_task`, { title: `P` } )
        const { task: { id } } = use( `add_task`, { title: `A`, project: `Home` } )
        expect( use( `update_task`, { id, parent_id } ).task ).toMatchObject( { parent_id, project: `Home` } )
    } )

    it( `makes, moves, deletes and restores projects`, () => {
        expect( use( `add_project`, { path: `Work/Clients` } ).project.path ).toBe( `Work/Clients` )
        const { task: { id } } = use( `add_task`, { title: `A`, project: `Clients` } )
        expect( use( `update_project`, { id: project_id( `Work/Clients` ), name: `Customers`, parent: null } ).project.path ).toBe( `Customers` )
        expect( () => use( `update_project`, { id: project_id( `Work` ), name: `Customers` } ) ).toThrow( /already/ )
        const { ids } = use( `delete_project`, { id: project_id( `Customers` ) } )
        expect( get_task( store, id ).project_id ).toBeUndefined()
        expect( use( `restore_project`, { ids } ).projects ).toMatchObject( [ { path: `Customers` } ] )
        expect( use( `get_task`, { id } ).task.project ).toBe( `Customers` )
        expect( () => use( `restore_project`, { ids } ) ).toThrow( /No deleted/ )

        use( `delete_project`, { id: project_id( `Customers` ) } )
        use( `add_project`, { path: `customers` } )
        expect( () => use( `restore_project`, { ids } ) ).toThrow( /another project/ )
        expect( () => use( `delete_project`, { id: `Work` } ) ).toThrow( /list_projects/ )
        expect( () => use( `update_project`, { id: project_id( `Work` ), name: `Work/New` } ) ).toThrow( /parent/ )

        // Without its deleted parent it would land on top, next to its namesake
        const { ids: [ , inner ] } = use( `delete_project`, { id: ( use( `add_project`, { path: `Old/customers` } ), project_id( `Old` ) ) } )
        expect( () => use( `restore_project`, { ids: [ inner ] } ) ).toThrow( /another project/ )
        expect( use( `add_project`, { path: `Solo/#` } ).project.path ).toBe( `Solo` )
    } )
} )

it( `stays quick with 10,000 tasks`, () => {
    const label = add_label( store, `x` )
    expect( label ).toBeTruthy()
    store.transaction( () => {
        for( let n = 0; n < 10_000; n++ ) add_task( store, { title: `Task ${ n }`, scheduled: n % 3 ? add_days( TODAY, n % 120 ) : undefined } )
    } )
    set_pref( store, `filter-horizons`, `task` )
    set_pref( store, `filter-horizons-outside`, `task` )
    use( `get_triage` )
    const started = performance.now()
    use( `get_horizons` )
    expect( performance.now() - started ).toBeLessThan( 2_000 )
} )
