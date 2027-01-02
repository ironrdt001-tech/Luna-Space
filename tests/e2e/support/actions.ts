import { expect, type Page } from '@playwright/test'
import type { TestUser } from './backend'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function signIn(page: Page, user: TestUser) {
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

/** Opens a CustomSelect (with or without FieldShell label) and picks an option by visible text. */
export async function selectCustomOption(page: Page, controlLabel: string, optionLabel: string) {
  const trigger = page.getByRole('button', {
    name: new RegExp(`^${escapeRegex(controlLabel)}(:|$)`),
  })
  await trigger.first().click()
  const listbox = page.getByRole('listbox').last()
  await expect(listbox).toBeVisible()
  await listbox.getByRole('option', { name: optionLabel, exact: true }).click()
}

/** Picks a YYYY-MM-DD date inside a DateTimeInput month-grid popover. */
export async function pickDateInDateTimeInput(page: Page, pickerLabel: string, isoDate: string) {
  const [yStr, mStr, dStr] = isoDate.split('-')
  const targetYear = Number(yStr)
  const targetMonth = Number(mStr) - 1
  const targetDay = String(Number(dStr))

  await page.getByRole('button', { name: `${pickerLabel} picker` }).click()
  const dialog = page.getByRole('dialog', { name: 'Choose date' })
  await expect(dialog).toBeVisible()

  const targetTitle = `${MONTHS[targetMonth]} ${targetYear}`
  for (let i = 0; i < 36; i++) {
    const header = (await dialog.locator('span').first().innerText()).trim()
    if (header === targetTitle) break
    const [curMonthName = '', curYearStr = '0'] = header.split(/\s+/)
    const curMonth = MONTHS.indexOf(curMonthName)
    const curYear = Number(curYearStr)
    const curVal = curYear * 12 + curMonth
    const tgtVal = targetYear * 12 + targetMonth
    await dialog
      .getByRole('button', { name: tgtVal > curVal ? 'Next month' : 'Previous month' })
      .click()
  }

  await dialog.getByRole('button', { name: targetDay, exact: true }).click()
  await expect(dialog).toBeHidden()
}

/** Signs a fresh account in and walks onboarding up to a created workspace + invitation link. */
export async function onboardWithInvite(page: Page, user: TestUser, workspace: string) {
  await page.goto('/auth/sign-in')
  await signIn(page, user)
  await expect(page.getByText('Step 1 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Workspace name').fill(workspace)
  await page.getByRole('button', { name: 'Create workspace' }).click()
  await page.getByRole('button', { name: 'Create invite link' }).click()
  return page.getByTestId('invite-link').inputValue()
}

export async function acceptInvite(page: Page, inviteUrl: string, user: TestUser) {
  await page.goto(inviteUrl)
  await page.getByRole('button', { name: 'Sign in to accept' }).click()
  await signIn(page, user)
  await page.getByRole('button', { name: 'Join workspace' }).click()
}
