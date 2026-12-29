import { expect, test } from '@playwright/test'
import { add } from './ui.js'

// Per-lane Horizons filters and saved list filters: synced prefs, so they survive reloads (and devices, see sync.spec)

const lane = ( page, name ) => page.getByRole( `region`, { name } )
const card = ( scope, title ) => scope.getByRole( `button`, { name: title, exact: true } )

test( `a Horizons lane keeps its own filter, on top of the board filter, across reloads`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Style guide #Reference`, { create: true } )
    await add( page, `Learn piano` )
    await add( page, `Read the manual tomorrow #Reference` )

    const someday = lane( page, `Someday` )
    await expect( card( someday, `Style guide` ) ).toBeVisible()

    // Someday: hide reference material; other lanes keep showing it
    await someday.getByRole( `button`, { name: `Filter Someday` } ).click()
    const field = someday.getByRole( `combobox`, { name: `Filter Someday` } )
    await expect( field ).toBeFocused()
    await field.fill( `!#Reference` )
    await field.press( `Enter` )
    await expect( card( someday, `Style guide` ) ).toHaveCount( 0 )
    await expect( card( someday, `Learn piano` ) ).toBeVisible()
    await expect( someday.getByText( /Showing 1 of 2/ ) ).toBeVisible()
    await expect( card( page, `Read the manual` ) ).toBeVisible()
    await expect( page ).toHaveURL( /\/horizons$/ )

    // Saved: back after a reload
    await page.reload()
    await expect( card( lane( page, `Someday` ), `Learn piano` ) ).toBeVisible()
    await expect( card( lane( page, `Someday` ), `Style guide` ) ).toHaveCount( 0 )
    await expect( lane( page, `Someday` ).getByRole( `button`, { name: `Edit filter !#Reference` } ) ).toBeVisible()

    // The board filter applies first, the lane's narrows further
    await page.getByRole( `button`, { name: /^Filter$/ } ).click()
    await page.getByRole( `combobox`, { name: `Filter`, exact: true } ).fill( `piano` )
    await page.getByRole( `combobox`, { name: `Filter`, exact: true } ).press( `Enter` )
    await expect( card( page, `Read the manual` ) ).toHaveCount( 0 )
    await expect( card( lane( page, `Someday` ), `Learn piano` ) ).toBeVisible()

    // Clearing the lane's filter brings the lane back
    await page.getByRole( `button`, { name: `Clear`, exact: true } ).first().click()
    await lane( page, `Someday` ).getByRole( `button`, { name: `Clear`, exact: true } ).click()
    await expect( card( lane( page, `Someday` ), `Style guide` ) ).toBeVisible()
} )

test( `a lane filter shows a matching subtask alone, and its card still moves`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Reading list` )
    await card( page, `Reading list` ).click()
    const panel = page.getByRole( `dialog`, { name: /Task: Reading list/ } )
    await panel.getByLabel( `Add subtask` ).fill( `Buy the book` )
    await panel.getByLabel( `Add subtask` ).press( `Enter` )
    await expect( panel.getByLabel( `Add subtask` ) ).toHaveValue( `` )
    await page.keyboard.press( `Escape` )

    const someday = lane( page, `Someday` )
    await someday.getByRole( `button`, { name: `Filter Someday` } ).click()
    await someday.getByRole( `combobox` ).fill( `book` ) // only the subtask matches
    await someday.getByRole( `combobox` ).press( `Enter` )
    await expect( card( someday, `Buy the book` ) ).toBeVisible()
    await expect( someday.locator( `.title` ).filter( { hasText: /^Reading list$/ } ) ).toHaveCount( 0 ) // only as its breadcrumb

    // Its Move button moves the family it belongs to
    await page.getByRole( `button`, { name: `Move Buy the book` } ).click()
    await page.getByRole( `menuitem`, { name: /Today/ } ).click()
    await expect( card( lane( page, `Today` ), `Reading list` ) ).toBeVisible()
} )

test( `switching projects mid-edit keeps each project's own filter`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Oil chain #Bike`, { create: true } )
    await add( page, `Water plants #Garden`, { create: true } )

    await page.goto( `/projects` )
    await page.getByRole( `main` ).getByRole( `link`, { name: /^Bike/ } ).first().click()
    await page.getByRole( `button`, { name: /^Filter$/ } ).click()
    await page.getByRole( `combobox`, { name: `Filter` } ).pressSequentially( `zzz` )
    // Straight to another project before the typing pause ends (no blur)
    await page.evaluate( () => {
        const id = [ ...document.querySelectorAll( `nav a[href^="/projects/"]` ) ].find( link => link.textContent.includes( `Garden` ) ).getAttribute( `href` )
        history.pushState( {}, ``, id )
        dispatchEvent( new PopStateEvent( `popstate` ) )
    } )
    await expect( page.getByRole( `heading`, { name: `Garden` } ) ).toBeVisible()
    await expect( card( page, `Water plants` ) ).toBeVisible()
    await expect( page.getByRole( `button`, { name: /^Edit filter/ } ) ).toHaveCount( 0 )

    // Bike kept the draft as its saved filter
    await page.goBack()
    await expect( page.getByRole( `heading`, { name: `Bike` } ) ).toBeVisible()
    await expect( page.getByRole( `button`, { name: `Edit filter zzz` } ) ).toBeVisible()
} )

test( `project, label and search filters are saved too`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Fix bike #Garage @weekend`, { create: true } )
    await add( page, `Sweep floor #Garage` )

    await page.goto( `/projects` )
    await page.getByRole( `main` ).getByRole( `link`, { name: /^Garage/ } ).first().click()
    await expect( page.getByRole( `heading`, { name: `Garage` } ) ).toBeVisible()
    await page.getByRole( `button`, { name: /^Filter/ } ).click()
    await page.getByRole( `combobox`, { name: `Filter` } ).fill( `bike` )
    await page.getByRole( `combobox`, { name: `Filter` } ).blur()
    await expect( card( page, `Sweep floor` ) ).toHaveCount( 0 )
    await expect( page ).not.toHaveURL( /q=/ )
    await page.waitForTimeout( 500 ) // let the filter reach disk before the reload

    await page.reload()
    await expect( page.getByRole( `button`, { name: `Edit filter bike` } ) ).toBeVisible()
    await expect( card( page, `Sweep floor` ) ).toHaveCount( 0 )

    await page.goto( `/search` )
    await page.getByRole( `combobox`, { name: `Search` } ).fill( `floor` )
    await page.getByRole( `combobox`, { name: `Search` } ).press( `Enter` )
    await expect( card( page, `Sweep floor` ) ).toBeVisible()
    await page.waitForTimeout( 500 ) // same: the search is saved a moment after it's typed
    await page.reload()
    await expect( page.getByRole( `combobox`, { name: `Search` } ) ).toHaveValue( /^floor/ )
    await expect( card( page, `Sweep floor` ) ).toBeVisible()

    // The last search opens selected: typing replaces it
    await expect( page.getByRole( `combobox`, { name: `Search` } ) ).toBeFocused()
    await page.keyboard.type( `bike` )
    await expect( page.getByRole( `combobox`, { name: `Search` } ) ).toHaveValue( `bike` )
    await expect( card( page, `Fix bike` ) ).toBeVisible()
} )
