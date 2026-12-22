import { expect, test } from '@playwright/test'
import { add } from './ui.js'

// Horizons "Sort" menu: orders every lane, saved as a synced pref

const someday = page => page.getByRole( `region`, { name: `Someday` } )
const titles = scope => scope.locator( `.title` )

const pick = async ( page, name ) => {
    await page.getByRole( `button`, { name: /^Sort/ } ).click()
    await page.getByRole( `group`, { name: `Sort by` } ).getByRole( `button`, { name, exact: true } ).click()
    await expect( page.getByRole( `group`, { name: `Sort by` } ) ).toBeHidden()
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

    // Saved
    await page.reload()
    await expect( page.getByRole( `button`, { name: `Sort, by Newest first` } ) ).toBeVisible()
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
