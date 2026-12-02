import { expect, test } from '@playwright/test'
import { add } from './ui.js'

// Horizons filter: projects, labels, priorities, date range; URL-backed, removable chips

const card = ( page, title ) => page.getByRole( `button`, { name: title, exact: true } )
const bar = page => page.getByRole( `group`, { name: `Horizons filter` } )

test( `horizons filter narrows by project, label, priority and dates`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Pitch deck #Work tomorrow p1`, { create: true } )
    await add( page, `Garden plan #Home @outside`, { create: true } )
    await add( page, `Fix gate #Home p2` )
    await add( page, `Loose idea` )

    // Project facet
    await bar( page ).getByRole( `button`, { name: /^Filter/ } ).click()
    const sheet = page.getByRole( `dialog`, { name: `Filter Horizons` } )
    await sheet.getByRole( `checkbox`, { name: `Home` } ).click()
    await expect( sheet.getByRole( `checkbox`, { name: `Home` } ) ).toBeChecked()
    await expect( card( page, `Garden plan` ) ).toBeVisible()
    await expect( card( page, `Fix gate` ) ).toBeVisible()
    await expect( card( page, `Pitch deck` ) ).toHaveCount( 0 )
    await expect( card( page, `Loose idea` ) ).toHaveCount( 0 )

    // AND across facets: Home + p2
    await sheet.getByRole( `button`, { name: `p2` } ).click()
    await expect( card( page, `Garden plan` ) ).toHaveCount( 0 )
    await expect( card( page, `Fix gate` ) ).toBeVisible()

    // Tab stays inside the dialog (focus trap survives the Escape handler)
    for( let i = 0; i < 12; i++ ) await page.keyboard.press( `Tab` )
    await expect( sheet.locator( `:focus` ) ).toHaveCount( 1 )

    // Clear, then label + date range
    await sheet.getByRole( `button`, { name: `Clear all` } ).click()
    await sheet.getByRole( `button`, { name: `@outside` } ).click()
    await expect( card( page, `Garden plan` ) ).toBeVisible()
    await expect( card( page, `Fix gate` ) ).toHaveCount( 0 )
    await sheet.getByRole( `button`, { name: `@outside` } ).click()
    await sheet.getByRole( `button`, { name: `Next 7 days` } ).click()
    await expect( card( page, `Pitch deck` ) ).toBeVisible()
    await expect( card( page, `Garden plan` ) ).toHaveCount( 0 )
    await sheet.getByRole( `button`, { name: `Show 1 task` } ).click()
    await expect( sheet ).toHaveCount( 0 )

    // Survives reload, chip removes the facet
    await page.reload()
    await expect( bar( page ).getByRole( `button`, { name: /^Filter · 1/ } ) ).toBeVisible()
    await expect( card( page, `Loose idea` ) ).toHaveCount( 0 )
    await bar( page ).getByRole( `button`, { name: /^Remove filter/ } ).click()
    await expect( card( page, `Loose idea` ) ).toBeVisible()
} )

test( `horizons filter ignores junk URL values and explains an empty board`, async ( { page } ) => {

    await page.goto( `/horizons` )
    await add( page, `Loose idea` )

    // Junk dates, unknown label/project/priority: no chips, nothing filtered
    await page.goto( `/horizons?from=garbage&to=2026-13-45&label=gone&project=nope&p=9` )
    await expect( bar( page ).getByRole( `button`, { name: `Filter` , exact: true } ) ).toBeVisible()
    await expect( card( page, `Loose idea` ) ).toBeVisible()

    // Reversed range is swapped; undated task hidden with an explanation
    await page.goto( `/horizons?from=2026-12-09&to=2026-12-02` )
    await expect( bar( page ).getByRole( `button`, { name: /Remove filter Dec 2 – Dec 9/ } ) ).toBeVisible()
    await expect( page.getByRole( `status` ).filter( { hasText: `No tasks match` } ) ).toBeVisible()
    await page.getByRole( `button`, { name: `Clear filter` } ).click()
    await expect( card( page, `Loose idea` ) ).toBeVisible()
} )
