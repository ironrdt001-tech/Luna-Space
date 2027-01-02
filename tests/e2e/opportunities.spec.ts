import { expect, test, type Browser, type Page } from '@playwright/test'
import {
  acceptInvite,
  onboardWithInvite,
  pickDateInDateTimeInput,
  selectCustomOption,
} from './support/actions'
import { createTestUser, localBackend } from './support/backend'

/** Two members in one workspace; B's browser runs in Los Angeles to test date-only display (AC-18). */
async function pair(browser: Browser): Promise<{ a: Page; b: Page }> {
  const [ua, ub] = await Promise.all([createTestUser('Ana'), createTestUser('Ben')])
  const a = await (await browser.newContext({ timezoneId: 'Asia/Kolkata' })).newPage()
  const url = await onboardWithInvite(a, ua, 'Opp Crew')
  await a.getByRole('button', { name: 'Go to my dashboard' }).click()
  const b = await (await browser.newContext({ timezoneId: 'America/Los_Angeles' })).newPage()
  await acceptInvite(b, url, ub)
  await expect(b.getByRole('heading', { level: 1, name: /, Ben/ })).toBeVisible()
  return { a, b }
}

test.describe('opportunities core (Phase 2)', () => {
  test.skip(!localBackend(), 'needs the local Supabase stack')

  test('add manually, keep date-only deadlines stable, change status, see history, respect privacy', async ({
    browser,
    isMobile,
  }) => {
    test.skip(isMobile, 'journey runs once on desktop')
    const { a, b } = await pair(browser)

    // A adds a shared hackathon with a date-only registration deadline and team size.
    await a.goto('/opportunities?view=list')
    await expect(a.getByRole('heading', { name: 'No opportunities yet' })).toBeVisible()
    await a.getByRole('link', { name: 'Add your first opportunity' }).click()
    await a.getByRole('button', { name: 'Enter manually' }).click()
    await a.getByLabel('Name').fill('Moonshot Hack 2027')
    await a.getByLabel('Link').fill('https://moonlabs.example/hack')
    await pickDateInDateTimeInput(a, 'Deadline', '2027-01-15')
    await a.getByRole('button', { name: 'Add more details' }).click()
    await a.getByLabel('Minimum team size').fill('2')
    await a.getByLabel('Maximum team size').fill('4')
    await a.getByRole('button', { name: 'Add to Luna' }).click()
    await a.getByRole('button', { name: 'Done', exact: true }).click()

    await expect(a.getByRole('heading', { name: 'Moonshot Hack 2027' })).toBeVisible()
    await expect(a.getByTestId('missing-info')).toContainText('eligibility')
    await a.getByRole('tab', { name: 'Dates' }).click()
    await expect(a.getByTestId('dates-list')).toContainText('15 Jan 2027')

    // A adds a private scholarship (Grant).
    await a.goto('/opportunities/new/manual')
    await a.getByRole('radio', { name: 'Grant' }).click()
    await a.getByLabel('Name').fill('Quiet Scholarship')
    await a.getByRole('switch', { name: 'Share with Opp Crew' }).click()
    await a.getByRole('button', { name: 'Add to Luna' }).click()
    await a.getByRole('button', { name: 'Done', exact: true }).click()
    await expect(a.getByRole('heading', { name: /Quiet Scholarship/ })).toBeVisible()

    // B sets a Los Angeles time zone; date-only values must still show the same calendar date.
    await b.goto('/settings/profile')
    await selectCustomOption(b, 'Time zone', 'America/Los Angeles')
    await b.getByRole('button', { name: 'Save', exact: true }).first().click()
    await expect(b.getByRole('status').filter({ hasText: 'Profile updated' })).toBeVisible()

    // B sees the shared one with the same calendar date, and not the private one.
    await b.goto('/opportunities?view=list')
    await expect(b.getByRole('link', { name: 'Moonshot Hack 2027' })).toBeVisible()
    await expect(b.getByRole('link', { name: 'Quiet Scholarship' })).toHaveCount(0)
    await b.getByRole('link', { name: 'Moonshot Hack 2027' }).click()
    await b.getByRole('tab', { name: 'Dates' }).click()
    await expect(b.getByTestId('dates-list')).toContainText('15 Jan 2027')

    // B moves it to Interested; A sees the change in history.
    await selectCustomOption(b, 'Change opportunity status', 'Interested')
    await expect(b.getByRole('status').filter({ hasText: 'Status: Interested' })).toBeVisible()

    await a.goto('/opportunities?view=pipeline')
    await expect(a.getByRole('region', { name: 'Discover' })).toContainText('Moonshot Hack 2027')
    await a.getByRole('link', { name: 'Moonshot Hack 2027' }).click()
    await a.getByRole('tab', { name: 'Sources & history' }).click()
    await expect(a.getByTestId('history-list')).toContainText('saved → interested')
    await expect(a.getByTestId('history-list')).toContainText('Ben')
    await expect(a.getByText('moonlabs.example')).toBeVisible()

    // Edit: move the registration deadline; history records old → new.
    await a.getByRole('link', { name: 'Edit' }).click()
    await pickDateInDateTimeInput(a, 'Deadline', '2027-01-18')
    await a.getByRole('button', { name: 'Save changes' }).click()
    await a.getByRole('tab', { name: 'Sources & history' }).click()
    await expect(a.getByTestId('history-list')).toContainText('15 Jan 2027 → 18 Jan 2027')

    // Recycle bin: A moves it away; B no longer sees it in the list.
    await a.getByRole('button', { name: 'Move to recycle bin' }).click()
    await a.getByRole('dialog').getByRole('button', { name: 'Move to recycle bin' }).click()
    await expect(a.getByRole('heading', { name: 'Opportunities', exact: true })).toBeVisible()
    await b.goto('/opportunities?view=list')
    await expect(b.getByRole('link', { name: 'Moonshot Hack 2027' })).toHaveCount(0)
  })
})
