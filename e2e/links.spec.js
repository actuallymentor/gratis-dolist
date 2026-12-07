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

test( `dragging from a link never moves the card`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Plan [doc](https://example.com/doc) tomorrow` )

    const card = page.locator( `[data-task-id]`, { has: page.getByRole( `button`, { name: `Plan doc`, exact: true } ) } )
    await expect( card ).toHaveAttribute( `draggable`, `true` )

    // Pointer down on the link, then a dragstart: the card cancels it
    const cancelled = await card.evaluate( node => {
        const link = node.querySelector( `.link` )
        link.dispatchEvent( new PointerEvent( `pointerdown`, { bubbles: true } ) )
        const event = new DragEvent( `dragstart`, { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() } )
        node.dispatchEvent( event )
        return event.defaultPrevented
    } )
    expect( cancelled ).toBe( true )

    // Pointer down on the words: a normal card drag
    const allowed = await card.evaluate( node => {
        node.querySelector( `.text` ).dispatchEvent( new PointerEvent( `pointerdown`, { bubbles: true } ) )
        const event = new DragEvent( `dragstart`, { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() } )
        node.dispatchEvent( event )
        return event.defaultPrevented
    } )
    expect( allowed ).toBe( false )
} )
