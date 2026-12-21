import { expect, test } from '@playwright/test'
import { add } from './ui.js'

// Triage filters, the sidebar Add task, shorthand search, deadline times

const card = ( page, title ) => page.getByRole( `button`, { name: title, exact: true } )
const field = page => page.getByRole( `combobox`, { name: `Filter` } )

test( `triage: undated by default; the filter query narrows / widens it and is saved (survives reloads)`, async ( { page } ) => {

    await page.goto( `/triage` )
    await expect( page.getByRole( `textbox`, { name: `New task` } ) ).toHaveCount( 0 ) // no inline add bar
    await add( page, `Loose idea` )
    await add( page, `Dentist tomorrow` )
    await add( page, `Report by fri` )
    await add( page, `Garden plan #Home`, { create: true } )

    await expect( card( page, `Loose idea` ) ).toBeVisible()
    await expect( card( page, `Garden plan` ) ).toBeVisible()
    await expect( card( page, `Dentist` ) ).toHaveCount( 0 )
    await expect( card( page, `Report` ) ).toHaveCount( 0 )

    // Collapsed: the default query is spelled out, nothing to reset
    await expect( page.getByRole( `button`, { name: `Edit filter !has:due !has:deadline` } ) ).toBeVisible()
    await expect( page.getByRole( `button`, { name: `Reset` } ) ).toHaveCount( 0 )
    await expect( page.getByRole( `button`, { name: /^Filter/ } ) ).not.toContainText( `2` ) // the default isn't "your" filter

    // Opening starts a fresh term: typing never glues onto the last one
    await page.getByRole( `button`, { name: /^Filter/ } ).click()
    await page.keyboard.type( `#Ho` )
    await expect( field( page ) ).toHaveValue( `!has:due !has:deadline #Ho` )
    await expect( page.getByRole( `option`, { name: /#Home/ } ) ).toBeVisible()

    await field( page ).fill( `!has:deadline` )
    await expect( card( page, `Dentist` ) ).toBeVisible()
    await expect( card( page, `Report` ) ).toHaveCount( 0 )
    await field( page ).fill( `!has:project` )
    await expect( card( page, `Report` ) ).toBeVisible()
    await expect( card( page, `Garden plan` ) ).toHaveCount( 0 )
    await field( page ).blur() // saved after a typing pause, or on blur
    await expect( page ).toHaveURL( /\/triage$/ ) // a synced pref, not the URL

    await page.reload()
    await expect( page.getByRole( `button`, { name: `Edit filter !has:project` } ) ).toBeVisible()
    await expect( card( page, `Garden plan` ) ).toHaveCount( 0 )
    await page.getByRole( `button`, { name: `Reset` } ).click()
    await expect( card( page, `Dentist` ) ).toHaveCount( 0 )
    await expect( card( page, `Garden plan` ) ).toBeVisible()

    // Emptied completely: everything shows, and Reset is still there to get back
    await page.getByRole( `button`, { name: /^Filter/ } ).click()
    await field( page ).fill( `` )
    await field( page ).press( `Enter` )
    await expect( card( page, `Report` ) ).toBeVisible()
    await expect( page.getByText( /default filter off/ ) ).toBeVisible()
    await page.getByRole( `button`, { name: `Reset` } ).click()
    await expect( card( page, `Report` ) ).toHaveCount( 0 )

    // Links from the old toggles still mean what they said
    await page.goto( `/triage?no_date=0&no_project=1` )
    await expect( page ).toHaveURL( /\/triage$/ ) // adopted as the saved filter, then dropped from the URL
    await expect( page.getByRole( `button`, { name: `Edit filter !has:deadline !has:project` } ) ).toBeVisible()
    await expect( card( page, `Dentist` ) ).toBeVisible()
    await expect( card( page, `Garden plan` ) ).toHaveCount( 0 )
    await expect( card( page, `Report` ) ).toHaveCount( 0 )
} )

test( `filter bar: autocomplete, GUI, help, F and Escape`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Garden plan #Home p1`, { create: true } )
    await add( page, `Rent every month #Home` )
    await add( page, `Report by fri` )

    await page.keyboard.press( `f` )
    await expect( field( page ) ).toBeFocused()

    // #ho → #Home; Enter inserts it with a trailing space
    await field( page ).pressSequentially( `#ho` )
    await expect( page.getByRole( `option`, { name: /#Home/ } ) ).toBeVisible()
    await page.keyboard.press( `Enter` )
    await expect( field( page ) ).toHaveValue( `#Home ` )
    await expect( card( page, `Report` ) ).toHaveCount( 0 )

    // ! negates, also in the suggestions
    await field( page ).pressSequentially( `!rec` )
    await expect( page.getByRole( `option`, { name: /!recurring One-off/ } ) ).toBeVisible()
    await page.keyboard.press( `Tab` )
    await expect( field( page ) ).toHaveValue( `#Home !recurring ` )
    await expect( card( page, `Garden plan` ) ).toBeVisible()
    await expect( card( page, `Rent` ) ).toHaveCount( 0 )
    await expect( page.locator( `main mark[data-type="not"]` ) ).toHaveText( `!` )

    // The GUI only writes text
    await page.getByRole( `button`, { name: `Filter controls` } ).click()
    await page.getByRole( `group`, { name: `Deadline` } ).getByRole( `button`, { name: `Lacks` } ).click()
    await expect( field( page ) ).toHaveValue( `#Home !recurring !has:deadline` )
    await page.getByRole( `group`, { name: `Priority` } ).getByRole( `button`, { name: /Priority 1/ } ).click()
    await expect( field( page ) ).toHaveValue( `#Home !recurring !has:deadline p1` )

    // A plain word + Enter is never hijacked by a suggestion (to → today); Enter collapses to the list
    await field( page ).press( `End` )
    await field( page ).pressSequentially( ` to` )
    await expect( page.getByRole( `option`, { name: /today/ } ) ).toBeVisible()
    await page.keyboard.press( `Enter` )
    await expect( field( page ) ).toHaveCount( 0 )
    await expect( page.getByRole( `button`, { name: /^Edit filter .* to$/ } ) ).toBeVisible()
    await page.getByRole( `button`, { name: /^Edit filter/ } ).click()
    await field( page ).press( `End` )
    await field( page ).press( `Backspace` )
    await field( page ).press( `Backspace` )
    await field( page ).press( `Backspace` )

    // ⓘ explains the syntax
    await page.getByRole( `button`, { name: `Filter syntax` } ).click()
    await expect( page.getByRole( `dialog`, { name: `Filter syntax` } ) ).toContainText( `has:deadline` )
    await page.getByRole( `button`, { name: `Got it` } ).click()

    // Escape collapses to a summary with a count badge; Clear empties it
    await field( page ).press( `Escape` )
    await expect( field( page ) ).toHaveCount( 0 )
    await expect( page.getByRole( `button`, { name: /^Filter( \d+ active)?$/ } ) ).toContainText( `4` )
    await expect( page.getByText( /Showing 1 of 3/ ) ).toBeVisible()
    await page.getByRole( `button`, { name: `Clear` } ).click()
    await expect( card( page, `Report` ) ).toBeVisible()
} )

test( `filter bar: and / or / groups, with errors flagged`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Garden plan #Home p1`, { create: true } )
    await add( page, `Report by fri p2` )
    await add( page, `Loose idea p3` )

    await page.keyboard.press( `f` )
    await field( page ).fill( `(#Home p1) or (has:deadline && p2)` )
    await expect( card( page, `Garden plan` ) ).toBeVisible()
    await expect( card( page, `Report` ) ).toBeVisible()
    await expect( card( page, `Loose idea` ) ).toHaveCount( 0 )
    await expect( page.locator( `main mark[data-type="op"]` ) ).toHaveText( [ `or`, `&&` ] )
    await expect( page.getByRole( `status` ).filter( { hasText: /and \/ or/ } ) ).toHaveCount( 0 )

    // Missing operator between groups: red, explained, still read as and
    await field( page ).fill( `(p1) (p2)` )
    await expect( page.locator( `main mark[data-type="error"]` ) ).toHaveText( `(` )
    await expect( page.getByText( `Add and / or between these` ) ).toBeVisible()

    // Mixing needs parentheses
    await field( page ).fill( `p1 or p3 and #Home` )
    await expect( page.locator( `main mark[data-type="error"]` ) ).toHaveText( `and` )
    await expect( page.getByText( `Mixing and with or: group with ( )` ) ).toBeVisible()

    // Autocomplete inside a group; the controls step aside for or-queries
    await field( page ).fill( `p3 or (` )
    await field( page ).pressSequentially( `#ho` )
    await page.keyboard.press( `Enter` )
    await expect( field( page ) ).toHaveValue( /^p3 or \(#Home/ )
    await page.getByRole( `button`, { name: `Filter controls` } ).click()
    await expect( page.getByText( /Edit it as text/ ) ).toBeVisible()
} )

test( `by tom 16 = deadline tomorrow at 16:00`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Submit form by tom 16` )
    const submit = page.locator( `[data-task-id]`, { has: card( page, `Submit form` ) } )
    await expect( submit.locator( `.deadline` ) ).toHaveText( /Tomorrow 16:00/ )

    await card( page, `Submit form` ).click()
    const detail = page.getByRole( `dialog`, { name: /Task: Submit form/ } )
    await expect( detail.getByRole( `button`, { name: /^Deadline/ } ) ).toHaveAttribute( `data-time`, `16:00` )
    await expect( detail.getByRole( `button`, { name: /^Scheduled/ } ) ).toHaveAttribute( `data-time`, `` )
} )

test( `search reads shorthand`, async ( { page } ) => {

    await page.goto( `/search` )
    await add( page, `Pitch deck #Work tomorrow p2`, { create: true } )
    await add( page, `Team lunch #work by next week` )
    await add( page, `Call bank @sensitive p1`, { create: true } )
    await add( page, `Taxes @sensitive p3` )

    const box = page.getByRole( `combobox`, { name: `Search` } )
    const results = async ( query, titles ) => {
        await box.fill( query )
        for( const title of [ `Pitch deck`, `Team lunch`, `Call bank`, `Taxes` ] ) {
            await expect( card( page, title ) ).toHaveCount( titles.includes( title ) ? 1 : 0 )
        }
    }

    await results( `#work by next week`, [ `Team lunch` ] )
    await expect( page.locator( `main mark` ) ).toHaveText( [ `#work`, `by next week` ] )
    await results( `tomorrow p2`, [ `Pitch deck` ] )
    await results( `@sensitive p1 p2 p4`, [ `Call bank` ] )
    await results( `#work`, [ `Pitch deck`, `Team lunch` ] )
    await results( `bank`, [ `Call bank` ] )
} )

test( `the detail fits a phone width`, async ( { page } ) => {
    await page.setViewportSize( { width: 375, height: 740 } )
    await page.goto( `/triage` )
    await add( page, `Narrow by tom 16` )
    await page.goto( `/search?q=narrow` )
    await card( page, `Narrow` ).click()
    const detail = page.getByRole( `dialog`, { name: /Task: Narrow/ } )
    const deadline = await detail.getByRole( `button`, { name: /^Deadline/ } ).boundingBox()
    expect( deadline.x + deadline.width ).toBeLessThanOrEqual( 375 )
    expect( await detail.evaluate( element => element.scrollWidth <= element.clientWidth ) ).toBe( true )
} )
