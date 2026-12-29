import { expect, test } from '@playwright/test'
import { add } from './ui.js'

// Families: subtasks fold into their parent's card in Triage / Horizons; a dated subtask pulls the parent in and is named

const title = ( scope, name ) => scope.getByRole( `button`, { name, exact: true } )
const card_of = ( page, name ) => page.locator( `article[data-task-id]` ).filter( { has: title( page, name ) } )

// Adds subtasks through the parent's detail panel, then closes it
const add_subtasks = async ( page, parent, subs ) => {
    await title( page, parent ).click()
    const panel = page.getByRole( `dialog`, { name: new RegExp( `Task: ${ parent }` ) } )
    for( const sub of subs ) {
        await panel.getByLabel( `Add subtask` ).fill( sub )
        await panel.getByLabel( `Add subtask` ).press( `Enter` )
        await expect( panel.getByLabel( `Add subtask` ) ).toHaveValue( `` )
    }
    await page.keyboard.press( `Escape` )
    await expect( panel ).toHaveCount( 0 )
}

test( `subtasks fold into the parent card; a dated one moves the family to Horizons, named`, async ( { page } ) => {

    await page.goto( `/triage` )
    await add( page, `Plan offsite` )
    await add_subtasks( page, `Plan offsite`, [ `Draft agenda` ] )

    // Triage: one card, child hidden behind the 0/1 fold
    const fold = page.getByRole( `button`, { name: /subtasks of Plan offsite/ } )
    await expect( fold ).toContainText( `0/1` )
    await expect( title( page, `Draft agenda` ) ).toHaveCount( 0 )
    await fold.click()
    await expect( page.getByRole( `list`, { name: `Subtasks of Plan offsite` } ).getByRole( `button`, { name: `Draft agenda`, exact: true } ) ).toBeVisible()

    // A dated subtask dates the family: it leaves Triage (No date is on)
    await add_subtasks( page, `Plan offsite`, [ `Book venue tomorrow` ] )
    await expect( title( page, `Plan offsite` ) ).toHaveCount( 0 )

    // Horizons: the parent sits in This week, naming the subtask; the subtask isn't its own card.
    // By the menu: a page load right after adding can beat the save
    await page.getByRole( `navigation`, { name: `Main` } ).getByRole( `link`, { name: `Horizons` } ).click()
    const week = page.getByRole( `region`, { name: `This week` } )
    await expect( title( week, `Plan offsite` ) ).toBeVisible()
    await expect( card_of( page, `Plan offsite` ) ).toContainText( `Book venue` )
    await expect( card_of( page, `Plan offsite` ) ).toContainText( `0/2` )
    await expect( card_of( page, `Book venue` ) ).toHaveCount( 0 )

    // Moving the card moves the subtask that dated it
    await page.getByRole( `button`, { name: `Move Plan offsite` } ).click()
    await expect( page.getByRole( `menu` ) ).toContainText( `Move “Book venue” to` )
    await page.getByRole( `menuitem`, { name: /Today/ } ).click()
    await expect( page.getByText( `Moved “Book venue” to Today` ) ).toBeVisible()
    await expect( title( page.getByRole( `region`, { name: `Today` } ), `Plan offsite` ) ).toBeVisible()

    // M on an unfolded subtask moves its family card
    await page.getByRole( `button`, { name: /Show subtasks of Plan offsite/ } ).click()
    await title( page.getByRole( `list`, { name: `Subtasks of Plan offsite` } ), `Draft agenda` ).focus()
    await page.keyboard.press( `m` )
    await expect( page.getByRole( `menu`, { name: `Move Plan offsite` } ) ).toBeVisible()
    await page.keyboard.press( `Escape` )

    // A filter matching only the subtask shows it on its own, with a breadcrumb (a ?q= link becomes the saved filter; clear it after)
    await page.goto( `/horizons?q=venue` )
    await expect( card_of( page, `Book venue` ).getByRole( `button`, { name: `Plan offsite` } ) ).toBeVisible()
    await page.getByRole( `button`, { name: `Clear` } ).click()
    await expect( page.getByRole( `button`, { name: `Edit filter venue` } ) ).toHaveCount( 0 )
    await page.waitForTimeout( 500 ) // let the cleared pref reach disk before the full-page goto below

    // Search lists the subtask on its own, with a breadcrumb that opens the parent
    await page.goto( `/search?q=venue` )
    const crumb = card_of( page, `Book venue` ).getByRole( `button`, { name: `Plan offsite` } )
    await expect( crumb ).toBeVisible()
    await crumb.click()
    await expect( page.getByRole( `dialog`, { name: /Task: Plan offsite/ } ) ).toBeVisible()
    await expect( page.getByRole( `region`, { name: `Subtasks` } ).locator( `[data-flash]` ) ).toContainText( `Book venue` ) // the subtask you came from glows
    await page.keyboard.press( `Escape` )

    // Completing the parent finishes its subtasks: none pop up as loose cards
    await page.goto( `/horizons` )
    await page.getByRole( `checkbox`, { name: `Complete Plan offsite` } ).click()
    await expect( page.getByText( `Completed “Plan offsite”` ) ).toBeVisible()
    await page.goto( `/search?q=agenda` )
    await expect( title( page, `Draft agenda` ) ).toHaveCount( 0 )
} )
