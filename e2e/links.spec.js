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
    // A real pointer click on the plain words (they pass clicks through to the stretched open button)
    const words = await card.getByText( `Read` ).boundingBox()
    await page.mouse.click( words.x + 6, words.y + words.height / 2 )
    await expect( page.getByRole( `dialog` ) ).toBeVisible()
    await expect( page.getByLabel( `Title` ) ).toHaveValue( `Read [the spec](https://example.com/spec) soon` )
} )

test( `unsafe link targets stay plain text`, async ( { page } ) => {

    await page.goto( `/triage` )
    await add( page, `Odd [x](javascript:alert) one` )
    await expect( page.getByRole( `button`, { name: `Odd [x](javascript:alert) one`, exact: true } ) ).toBeVisible()
    await expect( page.getByRole( `link`, { name: `x` } ) ).toHaveCount( 0 )
} )

test( `dragging from a link never moves the card; dragging the words does`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Plan [doc](https://example.com/doc) tomorrow` )
    const lane = page.locator( `main section[aria-label="This month"]` )
    const card = page.locator( `main [data-task-id]`, { has: page.getByRole( `button`, { name: `Plan doc`, exact: true } ) } )

    await card.getByRole( `link`, { name: `doc` } ).dragTo( lane )
    await expect( page.getByText( /^Moved to/ ) ).toHaveCount( 0 )

    // The words pass the pointer through to the stretched button, which drags the card
    await card.getByText( `Plan` ).dragTo( lane, { force: true } )
    await expect( page.getByText( `Moved to This month` ) ).toBeVisible()
} )
