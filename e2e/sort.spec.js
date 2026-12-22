import { expect, test } from '@playwright/test'
import { add } from './ui.js'

// Horizons "Sort" menu: orders every lane, saved as a synced pref

const someday = page => page.getByRole( `region`, { name: `Someday` } )
const titles = scope => scope.locator( `.title` )

const pick = async ( page, name ) => {
    await page.getByRole( `button`, { name: /^Sort/ } ).click()
    await page.getByRole( `menu`, { name: `Sort by` } ).getByRole( `menuitemradio`, { name, exact: true } ).click()
    await expect( page.getByRole( `menu`, { name: `Sort by` } ) ).toBeHidden()
}

test( `the board sorts every lane, across reloads, and goes back to its own order`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Cherry !3` )
    await add( page, `Apple` )
    await add( page, `Banana !1` )
    await add( page, `Zebra tomorrow !1` )
    await add( page, `Yak tomorrow` )

    const week = page.getByRole( `region`, { name: `This week` } )
    await expect( titles( someday( page ) ) ).toHaveText( [ `Banana`, `Cherry`, `Apple` ] )

    await pick( page, `Title` )
    await expect( titles( someday( page ) ) ).toHaveText( [ `Apple`, `Banana`, `Cherry` ] )
    await expect( titles( week ) ).toHaveText( [ `Yak`, `Zebra` ] )

    await pick( page, `Newest first` )
    await expect( titles( someday( page ) ) ).toHaveText( [ `Banana`, `Apple`, `Cherry` ] )

    // Saved (the write needs a moment to reach disk before a full reload)
    await page.waitForTimeout( 500 )
    await page.reload()
    await expect( page.getByRole( `button`, { name: `Sort: Newest first` } ) ).toBeVisible()
    await expect( titles( someday( page ) ) ).toHaveText( [ `Banana`, `Apple`, `Cherry` ] )

    // A filtered lane keeps the sort
    await someday( page ).getByRole( `button`, { name: `Filter Someday` } ).click()
    await someday( page ).getByRole( `combobox` ).fill( `!banana` )
    await someday( page ).getByRole( `combobox` ).press( `Enter` )
    await expect( titles( someday( page ) ) ).toHaveText( [ `Apple`, `Cherry` ] )
    await someday( page ).getByRole( `button`, { name: `Clear`, exact: true } ).click()

    await pick( page, `Default` )
    await expect( titles( someday( page ) ) ).toHaveText( [ `Banana`, `Cherry`, `Apple` ] )
    await expect( page.getByRole( `button`, { name: `Sort`, exact: true } ) ).toBeVisible()
} )

test( `due date and deadline sorts read their own field`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Has both in 3 days by in 5 days` )
    await add( page, `Only due in 2 days` )
    await add( page, `Only deadline by in 4 days` )

    const week = page.getByRole( `region`, { name: `This week` } )
    await expect( titles( week ) ).toHaveCount( 3 )
    await pick( page, `Due date` )
    await expect( titles( week ) ).toHaveText( [ `Only due`, `Has both`, `Only deadline` ] )
    await pick( page, `Deadline` )
    await expect( titles( week ) ).toHaveText( [ `Only deadline`, `Has both`, `Only due` ] )
} )

test( `with a lane filter, a subtask shown alone sorts by its own priority`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Parent !4` )
    await add( page, `Other item !2` )
    await someday( page ).getByRole( `button`, { name: `Parent`, exact: true } ).click()
    const panel = page.getByRole( `dialog`, { name: /Task: Parent/ } )
    await panel.getByLabel( `Add subtask` ).fill( `Urgent item !1` )
    await panel.getByLabel( `Add subtask` ).press( `Enter` )
    await expect( panel.getByLabel( `Add subtask` ) ).toHaveValue( `` )
    await page.keyboard.press( `Escape` )

    await someday( page ).getByRole( `button`, { name: `Filter Someday` } ).click()
    await someday( page ).getByRole( `combobox` ).fill( `item` )
    await someday( page ).getByRole( `combobox` ).press( `Enter` )
    await expect( titles( someday( page ) ) ).toHaveText( [ `Other item`, `Urgent item` ] )
    await pick( page, `Priority` )
    await expect( titles( someday( page ) ) ).toHaveText( [ `Urgent item`, `Other item` ] )
} )

test( `global keys rest while the menu is open, and work once it closes`, async ( { page, isMobile } ) => {
    test.skip( isMobile, `hardware keys` )

    await page.goto( `/horizons` )
    await expect( page.getByRole( `heading`, { name: `Horizons` } ) ).toBeVisible()
    await page.getByRole( `button`, { name: `Sort`, exact: true } ).click()
    await expect( page.getByRole( `menuitemradio`, { name: `Default` } ) ).toBeFocused()
    await page.keyboard.press( `f` )
    await expect( page.getByRole( `combobox`, { name: `Filter`, exact: true } ) ).toHaveCount( 0 )
    await expect( page.getByRole( `menu`, { name: `Sort by` } ) ).toBeVisible()

    await page.keyboard.press( `Escape` )
    await expect( page.getByRole( `menu`, { name: `Sort by` } ) ).toBeHidden()

    // Shift+Tab off the first choice closes it too, back on the button
    await page.keyboard.press( `Enter` )
    await expect( page.getByRole( `menuitemradio`, { name: `Default` } ) ).toBeFocused()
    await page.keyboard.press( `Shift+Tab` )
    await expect( page.getByRole( `menu`, { name: `Sort by` } ) ).toBeHidden()
    await expect( page.getByRole( `button`, { name: `Sort`, exact: true } ) ).toBeFocused()

    await page.keyboard.press( `f` )
    await expect( page.getByRole( `combobox`, { name: `Filter`, exact: true } ) ).toBeVisible()
} )
