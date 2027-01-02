import { expect, test, type Locator } from '@playwright/test'
import { createTestUser, localBackend } from './support/backend'

const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '1037x778', width: 1037, height: 778 },
  { name: '390x844', width: 390, height: 844 },
] as const

const MODES = ['mouse', 'touch'] as const
type Mode = (typeof MODES)[number]

async function activate(locator: Locator, mode: Mode) {
  if (mode === 'touch') {
    await locator.tap()
  } else {
    await locator.click()
  }
}

test.describe('signed-out auth and invite button clicks/taps', () => {
  for (const vp of VIEWPORTS) {
    for (const mode of MODES) {
      test(`${vp.name} (${mode}) — sign-up, sign-in, and invite buttons respond`, async ({
        browser,
        isMobile,
      }) => {
        test.skip(isMobile, 'runs once across explicit viewport matrix')
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          hasTouch: mode === 'touch',
          isMobile: vp.width < 500,
        })
        const page = await context.newPage()

        try {
          await page.goto('/auth/sign-up')
          await activate(page.getByRole('button', { name: 'Create account' }), mode)
          await expect(page.locator('[aria-invalid="true"]').first()).toBeVisible()

          await page.goto('/auth/sign-in')
          await activate(page.getByRole('button', { name: 'Sign in', exact: true }), mode)
          await expect(page.getByText('Enter a valid email address')).toBeVisible()

          await page.goto('/invite/test-token')
          await activate(page.getByRole('button', { name: 'Sign in to accept' }), mode)
          await expect(page).toHaveURL(/\/auth\/sign-in$/)
        } finally {
          await context.close()
        }
      })
    }
  }
})

test.describe('authenticated button clicks/taps and touch targets', () => {
  test.skip(!localBackend(), 'needs the local Supabase stack')

  for (const vp of VIEWPORTS) {
    for (const mode of MODES) {
      test(`${vp.name} (${mode}) — onboarding, /tasks, Home, /chat, Log out, and invite join`, async ({
        browser,
        isMobile,
      }) => {
        test.skip(isMobile, 'runs once across explicit viewport matrix')
        test.setTimeout(120_000)

        const [userA, userB] = await Promise.all([
          createTestUser(`ClickA-${vp.width}-${mode}`),
          createTestUser(`ClickB-${vp.width}-${mode}`),
        ])

        const ctxA = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          hasTouch: mode === 'touch',
          isMobile: vp.width < 500,
        })
        const pageA = await ctxA.newPage()

        const ctxB = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          hasTouch: mode === 'touch',
          isMobile: vp.width < 500,
        })
        const pageB = await ctxB.newPage()

        try {
          // 1. User A signs in and completes onboarding with real clicks/taps.
          await pageA.goto('/auth/sign-in')
          await pageA.getByLabel('Email').fill(userA.email)
          await pageA.getByLabel('Password', { exact: true }).fill(userA.password)
          await activate(pageA.getByRole('button', { name: 'Sign in', exact: true }), mode)
          await expect(pageA.getByText('Step 1 of 3')).toBeVisible()

          await activate(pageA.getByRole('button', { name: 'Continue' }), mode)
          await expect(pageA.getByText('Step 2 of 3')).toBeVisible()

          await pageA.getByLabel('Workspace name').fill(`Click Crew ${vp.width} ${mode}`)
          await activate(pageA.getByRole('button', { name: 'Create workspace' }), mode)
          await expect(pageA.getByText('Step 3 of 3')).toBeVisible()

          await activate(pageA.getByRole('button', { name: 'Create invite link' }), mode)
          const inviteUrl = await pageA.getByTestId('invite-link').inputValue()
          expect(inviteUrl).toMatch(/\/invite\/[A-Za-z0-9_-]{40,}$/)

          await activate(pageA.getByRole('button', { name: 'Go to my dashboard' }), mode)
          await expect(pageA.getByRole('heading', { level: 1 })).toBeVisible()

          // 2. /tasks empty state: header "New task" button opens dialog and creates a task.
          await pageA.goto('/tasks')
          await expect(
            pageA.getByRole('heading', { name: 'Nothing assigned to you yet.' }),
          ).toBeVisible()
          await activate(pageA.getByRole('button', { name: 'New task' }), mode)
          const dialog = pageA.getByRole('dialog')
          await expect(dialog).toBeVisible()
          const taskTitle = `Task ${vp.width} ${mode}`
          await dialog.getByLabel('Task').fill(taskTitle)
          await activate(dialog.getByRole('button', { name: 'Add task' }), mode)
          await expect(dialog).toBeHidden()
          await expect(pageA.getByText(taskTitle)).toBeVisible()

          // /tasks non-empty state: header "New task" button still opens dialog.
          await activate(pageA.getByRole('button', { name: 'New task' }), mode)
          await expect(pageA.getByRole('dialog')).toBeVisible()
          await pageA.keyboard.press('Escape')
          await expect(pageA.getByRole('dialog')).toBeHidden()

          // 3. Home "My tasks" card: inline "Add a task" has no duplicate project dropdown.
          await pageA.goto('/')
          const homeCard = pageA.locator('section[aria-labelledby="home-my-tasks-title"]')
          await expect(homeCard).toBeVisible()
          await activate(homeCard.getByRole('button', { name: 'Add a task' }), mode)
          const inlineForm = homeCard.locator('form')
          await expect(inlineForm).toBeVisible()
          await expect(homeCard.locator('select')).toHaveCount(0)
          await expect(inlineForm.locator('button[aria-haspopup="listbox"]')).toHaveCount(0)
          await expect(inlineForm.locator('input[type="text"]')).toHaveCount(1)

          // 4. /chat: "Send message" button is >=44x44 and sends on click/tap (no Enter key).
          await pageA.goto('/chat')
          const msgBox = pageA.getByRole('textbox', { name: 'Message' })
          if (!(await msgBox.isVisible().catch(() => false))) {
            await activate(pageA.getByRole('button', { name: /General/i }).first(), mode)
          }
          await expect(msgBox).toBeVisible()
          const msgText = `Click send ${vp.width} ${mode}`
          await msgBox.fill(msgText)
          const sendBtn = pageA.getByRole('button', { name: 'Send message' })
          await expect(sendBtn).toBeEnabled()
          const sendBox = await sendBtn.boundingBox()
          expect(sendBox?.width ?? 0).toBeGreaterThanOrEqual(44)
          expect(sendBox?.height ?? 0).toBeGreaterThanOrEqual(44)
          await activate(sendBtn, mode)
          await expect(pageA.getByTestId('chat-messages')).toContainText(msgText)

          // 5. Account menu "Log out" button is >=44px tall and signs out on click/tap.
          const acctTrigger = pageA.locator('header button[aria-expanded]').last()
          await activate(acctTrigger, mode)
          const logoutBtn = pageA.getByRole('button', { name: 'Log out' })
          await expect(logoutBtn).toBeVisible()
          await expect
            .poll(async () => (await logoutBtn.boundingBox())?.height ?? 0)
            .toBeGreaterThanOrEqual(44)
          await activate(logoutBtn, mode)
          await expect(pageA).toHaveURL(/\/auth\/sign-in$/)

          // 6. User B accepts the invite via real clicks/taps.
          await pageB.goto(inviteUrl)
          await activate(pageB.getByRole('button', { name: 'Sign in to accept' }), mode)
          await pageB.getByLabel('Email').fill(userB.email)
          await pageB.getByLabel('Password', { exact: true }).fill(userB.password)
          await activate(pageB.getByRole('button', { name: 'Sign in', exact: true }), mode)
          await activate(pageB.getByRole('button', { name: 'Join workspace' }), mode)
          await expect(pageB.getByRole('heading', { level: 1 })).toBeVisible()
        } finally {
          await ctxA.close()
          await ctxB.close()
        }
      })
    }
  }
})
