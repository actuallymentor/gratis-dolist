import { describe, expect, it } from 'vitest'
import {
    add_label, add_project, add_task, ensure_project, update_project, delete_project, restore_project, rename_label, delete_label, restore_label, find_label, complete_task, completed_history, create_dolist_store, delete_task,
    get_labels, get_projects, get_task, get_tasks, restore_task, search_tasks, set_labels, uncomplete_task, update_task, set_pref, get_pref,
} from '../src/index.js'

// Memory store with a controllable clock
const make = ( start = 1_000 ) => {
    let now = start
    const { store } = create_dolist_store( { persist: false, get_now: () => now } )
    const tick = ( ms = 1 ) => {
        now += ms
    }
    return { store, tick }
}

describe( `create_dolist_store`, () => {

    it( `seeds meta idempotently`, async () => {
        const { store, ready } = create_dolist_store( { persist: false } )
        await ready
        expect( store.getRow( `meta`, `schema` ) ).toEqual( { version: 1, min_client: 1 } )
    } )

} )

describe( `tasks`, () => {

    it( `adds with uuid v7, labels and project`, () => {
        const { store } = make()
        const project_id = add_project( store, `Home` )
        const id = add_task( store, { title: `Buy milk`, project_id, labels: [ `@errand`, `shop` ], priority: 2, notes: `` } )

        expect( id ).toMatch( /^[0-9a-f]{8}-[0-9a-f]{4}-7/ )
        expect( get_task( store, id ) ).toMatchObject( { id, title: `Buy milk`, project: `Home`, project_id, priority: 2, labels: [ `errand`, `shop` ], created_at: 1_000 } )
        expect( get_task( store, id ) ).not.toHaveProperty( `notes` )
    } )

    it( `requires a title`, () => {
        const { store } = make()
        expect( () => add_task( store, { title: `  ` } ) ).toThrow( /title/ )
    } )

    it( `updates, clears cells and replaces labels`, () => {
        const { store } = make()
        const id = add_task( store, { title: `A`, labels: [ `x`, `y` ], deadline: `2026-12-01` } )
        update_task( store, id, { title: `B`, deadline: null, labels: [ `y`, `z` ] } )

        const task = get_task( store, id )
        expect( task ).toMatchObject( { title: `B`, labels: [ `y`, `z` ] } )
        expect( task ).not.toHaveProperty( `deadline` )

        // Removed membership stays as on = false for merge history
        const x = get_labels( store ).find( ( { name } ) => name === `x` ).id
        expect( store.getCell( `task_labels`, `${ id }:${ x }`, `on` ) ).toBe( false )
        expect( update_task( store, `nope`, { title: `C` } ) ).toBe( false )
    } )

    it( `reuses labels case-insensitively`, () => {
        const { store } = make()
        const id = add_label( store, `Work` )
        expect( add_label( store, `work` ) ).toBe( id )
        set_labels( store, add_task( store, { title: `t` } ), [ `WORK` ] )
        expect( get_labels( store ) ).toHaveLength( 1 )
    } )

    it( `tombstones and restores, edits never resurrect`, () => {
        const { store } = make()
        const id = add_task( store, { title: `A` } )
        delete_task( store, id )
        update_task( store, id, { title: `B`, deleted_at: null } )

        expect( get_tasks( store ) ).toHaveLength( 0 )
        expect( get_tasks( store, { include_deleted: true } )[ 0 ] ).toMatchObject( { title: `B` } )

        restore_task( store, id )
        expect( get_tasks( store ) ).toHaveLength( 1 )
    } )

    it( `deleting a parent orphans live subtasks into its project`, () => {
        const { store } = make()
        const project_id = add_project( store, `Home` )
        const parent = add_task( store, { title: `Move`, project_id } )
        const child = add_task( store, { title: `Pack`, parent_id: parent } )
        const elsewhere = add_task( store, { title: `Label boxes`, parent_id: parent, project_id: add_project( store, `Other` ) } )
        const gone = add_task( store, { title: `Old`, parent_id: parent } )
        delete_task( store, gone )

        delete_task( store, parent )
        expect( get_task( store, child ) ).toMatchObject( { project_id } )
        expect( get_task( store, child ) ).not.toHaveProperty( `parent_id` )
        expect( get_task( store, elsewhere ) ).toMatchObject( { project_id } )
        expect( store.getCell( `tasks`, gone, `parent_id` ) ).toBe( parent )

        // Restore does not re-parent
        restore_task( store, parent )
        expect( get_task( store, child ) ).not.toHaveProperty( `parent_id` )
    } )

    it( `orphans subtasks of an Inbox parent into the Inbox`, () => {
        const { store } = make()
        const parent = add_task( store, { title: `Move` } )
        const child = add_task( store, { title: `Pack`, parent_id: parent, project_id: add_project( store, `Stale` ) } )
        delete_task( store, parent )
        expect( store.getRow( `tasks`, child ) ).not.toHaveProperty( `project_id` )
    } )

    it( `falls back to Inbox when the project is deleted`, () => {
        const { store } = make()
        const project_id = add_project( store, `Gone` )
        const id = add_task( store, { title: `A`, project_id } )
        store.setCell( `projects`, project_id, `deleted_at`, 5 )
        expect( get_task( store, id ) ).toMatchObject( { project: undefined } )
        expect( get_task( store, id ) ).not.toHaveProperty( `project_id` )
    } )

    it( `keeps identity of untouched tasks across edits`, () => {
        const { store } = make()
        const a = add_task( store, { title: `A` } )
        const b = add_task( store, { title: `B` } )
        const before = get_tasks( store )
        update_task( store, a, { title: `A2` } )
        const after = get_tasks( store )

        expect( after.find( t => t.id === b ) ).toBe( before.find( t => t.id === b ) )
        expect( after.find( t => t.id === a ).title ).toBe( `A2` )
    } )

} )

describe( `completion`, () => {

    it( `completes and reopens non-recurring tasks`, () => {
        const { store, tick } = make()
        const id = add_task( store, { title: `A` } )
        tick( 10 )
        complete_task( store, id )

        expect( get_tasks( store ) ).toHaveLength( 0 )
        expect( get_tasks( store, { include_completed: true } )[ 0 ].completed_at ).toBe( 1_010 )

        uncomplete_task( store, id )
        expect( get_tasks( store ) ).toHaveLength( 1 )
    } )

    it( `completing a parent finishes its open subtasks; undo reopens exactly those`, () => {
        const { store, tick } = make()
        const parent = add_task( store, { title: `P` } )
        const open = add_task( store, { title: `Open`, parent_id: parent } )
        const deep = add_task( store, { title: `Deep`, parent_id: open } )
        const done = add_task( store, { title: `Done`, parent_id: parent } )
        tick( 5 )
        complete_task( store, done )
        tick( 5 )
        complete_task( store, parent )
        expect( get_tasks( store ) ).toHaveLength( 0 )

        uncomplete_task( store, parent )
        expect( get_tasks( store ).map( ( { id } ) => id ).sort() ).toEqual( [ parent, open, deep ].sort() )
        expect( get_task( store, done ).completed_at ).toBe( 1_005 )
    } )

    it( `writes idempotent per-occurrence completions for recurring tasks`, () => {
        const { store, tick } = make()
        const id = add_task( store, { title: `Water plants`, recur: { every: `week` }, scheduled: `2026-11-24` } )

        expect( complete_task( store, id, { today: `2026-11-24` } ) ).toBe( `2026-11-24` )
        tick()
        complete_task( store, id, { today: `2026-11-24` } )
        complete_task( store, id, { occurrence: `2026-12-01` } )

        const task = get_task( store, id )
        expect( task.recur ).toEqual( { every: `week` } )
        expect( task.completions.map( c => c.occurrence ) ).toEqual( [ `2026-11-24`, `2026-12-01` ] )
        expect( task.completions[ 0 ].at ).toBe( 1_000 )
        expect( get_tasks( store ) ).toHaveLength( 1 )

        // Undo: latest by default, or a named occurrence
        uncomplete_task( store, id )
        expect( get_task( store, id ).completions.map( c => c.occurrence ) ).toEqual( [ `2026-11-24` ] )
        uncomplete_task( store, id, `2026-11-24` )
        expect( get_task( store, id ).completions ).toEqual( [] )
    } )

    it( `keeps unparseable recurrence verbatim`, () => {
        const { store } = make()
        const id = add_task( store, { title: `t`, recur: `every 3rd tue` } )
        expect( get_task( store, id ).recur ).toEqual( { raw: `every 3rd tue`, unparsed: true } )
    } )

    it( `lists completed history newest first`, () => {
        const { store, tick } = make()
        const a = add_task( store, { title: `A` } )
        const r = add_task( store, { title: `R`, recur: { every: `day` } } )
        complete_task( store, a )
        tick()
        complete_task( store, r, { occurrence: `2026-11-24`, skipped: true } )
        tick()
        complete_task( store, r, { occurrence: `2026-11-25` } )

        const history = completed_history( store )
        expect( history.map( ( { task, occurrence } ) => [ task.title, occurrence ] ) ).toEqual( [ [ `R`, `2026-11-25` ], [ `R`, `2026-11-24` ], [ `A`, undefined ] ] )
        expect( history[ 1 ].skipped ).toBe( true )
        expect( completed_history( store, { limit: 1 } ) ).toHaveLength( 1 )
    } )

} )

describe( `search_tasks`, () => {

    it( `matches title + notes, case and diacritic insensitive`, () => {
        const { store } = make()
        add_task( store, { title: `Café with Zoë` } )
        add_task( store, { title: `Call`, notes: `ask about the CAFE menu` } )
        const gone = add_task( store, { title: `cafe deleted` } )
        delete_task( store, gone )

        expect( search_tasks( store, `cafe` ) ).toHaveLength( 2 )
        expect( search_tasks( store, `ZOE café` ).map( t => t.title ) ).toEqual( [ `Café with Zoë` ] )
        expect( search_tasks( store, `  ` ) ).toEqual( [] )
    } )

    it( `sees edits after the first search`, () => {
        const { store } = make()
        const id = add_task( store, { title: `alpha` } )
        expect( search_tasks( store, `beta` ) ).toHaveLength( 0 )
        update_task( store, id, { notes: `béta` } )
        expect( search_tasks( store, `beta` ) ).toHaveLength( 1 )
    } )

} )

describe( `ensure_project`, () => {

    it( `finds or creates each level of a path, case-insensitively`, () => {
        const { store } = make()
        const clients = ensure_project( store, `#Work/Clients` )
        const work = get_projects( store ).find( ( { name } ) => name === `Work` )
        expect( store.getCell( `projects`, clients, `parent_id` ) ).toBe( work.id )
        expect( ensure_project( store, `work/clients` ) ).toBe( clients )
        expect( ensure_project( store, `Work` ) ).toBe( work.id )

        // Same name under another parent is a different project
        const home_clients = ensure_project( store, `Home/Clients` )
        expect( home_clients ).not.toBe( clients )
        expect( get_projects( store ) ).toHaveLength( 4 )
        expect( ensure_project( store, ` / ` ) ).toBeNull()
    } )

} )

describe( `project CRUD`, () => {

    it( `sets and clears a color; tasks carry it as project_color`, () => {
        const { store } = make()
        const work = ensure_project( store, `Work` )
        const id = add_task( store, { title: `Plan`, project_id: work } )
        expect( get_task( store, id ) ).not.toHaveProperty( `project_color` )
        expect( update_project( store, work, { color: `blue` } ) ).toBeNull()
        expect( get_task( store, id ) ).toMatchObject( { project: `Work`, project_color: `blue` } )
        expect( update_project( store, work, { color: null } ) ).toBeNull()
        expect( store.getCell( `projects`, work, `color` ) ).toBeUndefined()
        expect( get_task( store, id ) ).not.toHaveProperty( `project_color` )
    } )

    it( `a color-only change passes even with same-named siblings; a duplicated task never stores project_color`, () => {
        const { store } = make()
        const a = add_project( store, `Work` )
        add_project( store, `Work` ) // two offline devices each made one
        expect( update_project( store, a, { color: `red` } ) ).toBeNull()
        const copy = add_task( store, { title: `Copy`, project_id: a, project_color: `blue` } )
        expect( store.getCell( `tasks`, copy, `project_color` ) ).toBeUndefined()
        expect( get_task( store, copy ).project_color ).toBe( `red` )
    } )

    it( `renames and moves, refusing empty names and moves into its own subtree`, () => {
        const { store } = make()
        const clients = ensure_project( store, `Work/Clients` )
        const work = store.getCell( `projects`, clients, `parent_id` )
        const home = ensure_project( store, `Home` )

        expect( update_project( store, clients, { name: ` #Big/clients ` } ) ).toBeNull()
        expect( store.getCell( `projects`, clients, `name` ) ).toBe( `Big clients` )
        expect( update_project( store, clients, { name: `  ` } ) ).toBe( `name` )
        expect( update_project( store, work, { parent_id: clients } ) ).toBe( `cycle` )
        expect( update_project( store, work, { parent_id: work } ) ).toBe( `cycle` )

        expect( update_project( store, clients, { parent_id: home } ) ).toBeNull()
        expect( store.getCell( `projects`, clients, `parent_id` ) ).toBe( home )
        expect( update_project( store, clients, { parent_id: null } ) ).toBeNull()
        expect( store.hasCell( `projects`, clients, `parent_id` ) ).toBe( false )
        expect( update_project( store, `nope`, { name: `x` } ) ).toBe( `missing` )

        // Sibling names stay unique, by rename or by move
        const home_clients = ensure_project( store, `Home/Big clients` )
        expect( update_project( store, clients, { name: `home` } ) ).toBe( `taken` )
        expect( update_project( store, home_clients, { parent_id: null } ) ).toBe( `taken` )
    } )

    it( `deletes a project with its subprojects; tasks read unfiled until restored`, () => {
        const { store, tick } = make()
        const clients = ensure_project( store, `Work/Clients` )
        const work = store.getCell( `projects`, clients, `parent_id` )
        const old = ensure_project( store, `Work/Old` )
        delete_project( store, old )
        tick()
        const task = add_task( store, { title: `Invoice`, project_id: clients } )

        const deleted = delete_project( store, work )
        expect( get_projects( store ) ).toHaveLength( 0 )
        expect( get_task( store, task ).project_id ).toBeUndefined()

        // Restore brings back what went together, not what was deleted earlier
        restore_project( store, deleted )
        expect( get_projects( store ).map( ( { name } ) => name ).sort() ).toEqual( [ `Clients`, `Work` ] )
        expect( get_task( store, task ).project_id ).toBe( clients )
        expect( delete_project( store, `nope` ) ).toEqual( [] )
    } )

} )

describe( `label CRUD`, () => {

    it( `renames (no empty or taken names), deletes and restores with memberships intact`, () => {
        const { store } = make()
        const task = add_task( store, { title: `Call`, labels: [ `phone`, `errands` ] } )
        const phone = find_label( store, `phone` )

        expect( rename_label( store, phone, `@Calls` ) ).toBe( true )
        expect( get_task( store, task ).labels ).toEqual( [ `Calls`, `errands` ] )
        expect( rename_label( store, phone, `Errands` ) ).toBe( false )
        expect( rename_label( store, phone, ` ` ) ).toBe( false )

        delete_label( store, phone )
        expect( get_task( store, task ).labels ).toEqual( [ `errands` ] )
        restore_label( store, phone )
        expect( get_task( store, task ).labels ).toEqual( [ `Calls`, `errands` ] )

        // Name taken meanwhile: Undo merges into the live label instead of making a twin
        delete_label( store, phone )
        const other = add_task( store, { title: `Fax`, labels: [ `calls` ] } )
        restore_label( store, phone )
        expect( get_labels( store ).filter( ( { name } ) => name.toLowerCase() === `calls` ) ).toHaveLength( 1 )
        expect( get_task( store, task ).labels ).toEqual( [ `calls`, `errands` ] )
        expect( get_task( store, other ).labels ).toEqual( [ `calls` ] )
    } )

} )

describe( `project loops (merged offline moves)`, () => {

    it( `are cut at the smallest id: deleting the shown child keeps the shown parent`, () => {
        const { store } = make()
        const a = add_project( store, { name: `A` } )
        const b = add_project( store, { name: `B`, parent_id: a } )
        store.setCell( `projects`, a, `parent_id`, b ) // what a merge of two offline moves leaves behind

        const [ root, child ] = [ a, b ].sort()
        expect( delete_project( store, child ) ).toEqual( [ child ] )
        expect( get_projects( store ).map( ( { id } ) => id ) ).toEqual( [ root ] )
    } )

} )

describe( `prefs`, () => {

    it( `stores strings (empty included), clears on null`, () => {
        const { store } = make()
        expect( get_pref( store, `filter-triage` ) ).toBeUndefined()
        set_pref( store, `filter-triage`, `#home` )
        expect( get_pref( store, `filter-triage` ) ).toBe( `#home` )
        set_pref( store, `filter-triage`, `` )
        expect( get_pref( store, `filter-triage` ) ).toBe( `` )
        set_pref( store, `filter-triage`, null )
        expect( get_pref( store, `filter-triage` ) ).toBeUndefined()
    } )
} )
