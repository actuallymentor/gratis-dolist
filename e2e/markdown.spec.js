import { expect, test } from '@playwright/test'
import { add } from './ui.js'

// Card titles render inline markdown; the detail editor shows the raw source

const TITLE = `Write monthly Mentor newsletter [login](https://mentor.email) **soon**`

test( `card title renders markdown links, detail exposes the source`, async ( { page, context } ) => {

    await page.goto( `/triage` )
    await expect( page.getByRole( `heading`, { name: `Triage` } ) ).toBeVisible()
    await add( page, TITLE )

    const card = page.locator( `[data-task-id]`, { hasText: `Write monthly Mentor newsletter` } )
    const link = card.getByRole( `link`, { name: `login` } )
    await expect( link ).toHaveAttribute( `href`, `https://mentor.email` )
    await expect( card.locator( `strong` ) ).toHaveText( `soon` )
    await expect( card.getByRole( `button`, { name: `Write monthly Mentor newsletter login soon`, exact: true } ) ).toBeVisible()

    // The link opens a new tab, not the task
    await context.route( `https://mentor.email/**`, route => route.fulfill( { body: `ok` } ) )
    const [ tab ] = await Promise.all( [ context.waitForEvent( `page` ), link.click() ] )
    expect( tab.url() ).toContain( `mentor.email` )
    await tab.close()
    await expect( page.getByRole( `dialog` ) ).toHaveCount( 0 )

    // Clicking the title text opens the detail, which edits the raw markdown
    await card.locator( `.title` ).click( { position: { x: 4, y: 4 } } )
    await expect( page.getByRole( `dialog` ).getByLabel( `Title` ) ).toHaveValue( TITLE )
} )
