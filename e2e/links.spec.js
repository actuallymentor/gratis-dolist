import { expect, test } from '@playwright/test'
import { add } from './ui.js'

// Inline markdown links in titles: live <a> in the card, title text still opens the task

test( `markdown links in a title render as links; the rest still opens the task`, async ( { page } ) => {

    await page.goto( `/triage` )
    await add( page, `Read [the spec](https://example.com/spec) soon` )

    const title = page.getByRole( `button`, { name: `Read the spec soon`, exact: true } )
    const card = page.locator( `[data-task-id]`, { has: title } )
    const link = card.getByRole( `link`, { name: `the spec` } )
    await expect( link ).toHaveAttribute( `href`, `https://example.com/spec` )
    await expect( link ).toHaveAttribute( `target`, `_blank` )

    // Clicking the link opens a tab, not the task
    const [ popup ] = await Promise.all( [ page.waitForEvent( `popup` ), link.click() ] )
    await popup.close()
    await expect( page.getByRole( `dialog` ) ).toHaveCount( 0 )

    // Clicking the plain words opens the detail, with the raw markdown editable
    await card.getByText( `Read` ).click( { force: true } ) // the words pass clicks through to the stretched button
    await expect( page.getByRole( `dialog` ) ).toBeVisible()
    await expect( page.getByLabel( `Title` ) ).toHaveValue( `Read [the spec](https://example.com/spec) soon` )
} )

test( `unsafe link targets stay plain text`, async ( { page } ) => {

    await page.goto( `/triage` )
    await add( page, `Odd [x](javascript:alert) one` )
    await expect( page.getByRole( `button`, { name: `Odd [x](javascript:alert) one`, exact: true } ) ).toBeVisible()
    await expect( page.getByRole( `link`, { name: `x` } ) ).toHaveCount( 0 )
} )
