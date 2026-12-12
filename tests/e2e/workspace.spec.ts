import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const paths = [['/', 'Overview'], ['/releases', 'Releases'], ['/infrastructure', 'Infrastructure'], ['/operations', 'Operations'], ['/pipelines', 'Pipelines']] as const
const detail = (page: Page) => page.getByRole('dialog', { name: /^Release v/ })
const inspectState = (page: Page, status: string) => expect(detail(page).locator('.detail-status').getByText(status, { exact: true })).toBeVisible({ timeout: 18_000 })

async function openCreate(page: Page) {
  await page.getByRole('button', { name: 'Create release', exact: true }).click()
  return page.getByRole('dialog', { name: 'Create release' })
}

test('healthy release writes pipeline and history', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Run a release' }).click()
  await inspectState(page, 'Completed')
  await expect(detail(page).getByRole('button', { name: /Promote Passed/ })).toBeVisible()
  await detail(page).getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('textbox', { name: 'Search releases' }).fill('1.4.0')
  await expect(page.getByRole('row').filter({ hasText: 'v1.4.0' })).toHaveCount(1)
})

test('configured rolling replicas are applied to the simulated workload', async ({ page }) => {
  await page.goto('/releases')
  const form = await openCreate(page)
  await form.getByLabel('Version').fill('1.6.0')
  await form.getByLabel('Replica count').fill('5')
  await form.getByRole('button', { name: 'Create & execute' }).click()
  await inspectState(page, 'Completed')
  await expect(detail(page).getByText('Candidate replicas').locator('..')).toContainText('5')
  await detail(page).getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('link', { name: 'Infrastructure', exact: true }).click()
  await expect(page.getByText('5 / 5 / 5')).toBeVisible()
})

test('canary retries no failed traffic step and automatically rolls back', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Canary rollback/ }).click()
  await inspectState(page, 'Rolled back')
  await expect(detail(page).getByText('Error rate 8% (maximum 2%)')).toBeVisible()
  await expect(detail(page).getByText('Candidate traffic').locator('..')).toContainText('0%')
  await detail(page).getByRole('button', { name: 'Events' }).click()
  await expect(detail(page).getByText('Rollback verified', { exact: true })).toBeVisible()
})

test('blue-green promotion waits for approval and changes active traffic', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Blue-green promotion/ }).click()
  await inspectState(page, 'Awaiting approval')
  await expect(detail(page).getByText('Candidate traffic').locator('..')).toContainText('0%')
  await detail(page).getByRole('button', { name: 'Approve promotion' }).click()
  await page.getByRole('button', { name: 'Confirm approval' }).click()
  await inspectState(page, 'Completed')
  await expect(detail(page).getByText('Candidate traffic').locator('..')).toContainText('100%')
})

test('rejected production approval keeps pipeline promotion cancelled', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Blue-green promotion/ }).click()
  await inspectState(page, 'Awaiting approval')
  await detail(page).getByRole('button', { name: 'Reject approval' }).click()
  await page.getByRole('button', { name: 'Confirm rejection' }).click()
  await inspectState(page, 'Cancelled')
  await expect(detail(page).getByRole('button', { name: /Promote Cancelled/ })).toBeVisible()
})

test('policy denial blocks downstream workload mutation', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Security gate rejection/ }).click()
  await inspectState(page, 'Failed')
  await expect(detail(page).getByRole('button', { name: /Deploy Skipped/ })).toBeVisible()
  await detail(page).getByRole('button', { name: 'Policies' }).click()
  await expect(detail(page).getByText('Synthetic workload fails a mandatory rule. Disable privileged execution.', { exact: true })).toBeVisible()
})

test('gitops shows actual field drift then reconciles it', async ({ page }) => {
  await page.goto('/infrastructure?tab=gitops')
  await page.getByLabel('Drift type').selectOption('configuration')
  await page.getByRole('button', { name: 'Simulate drift' }).click()
  await expect(page.getByText('Out of sync', { exact: true })).toBeVisible()
  await expect(page.getByRole('row', { name: /config standard debug Drift/ })).toBeVisible()
  await page.getByRole('button', { name: 'Preview sync' }).click()
  await expect(page.getByRole('dialog').getByText('debug → standard')).toBeVisible()
  await page.getByRole('button', { name: 'Synchronize', exact: true }).click()
  await expect(page.getByText('Synced', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('row', { name: /config standard standard Match/ })).toBeVisible()
})

test('cancelling an active run prevents further execution', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Run a release' }).click()
  await detail(page).getByRole('button', { name: 'Cancel release' }).click()
  await inspectState(page, 'Cancelled')
  await expect(detail(page).getByRole('button', { name: /Deploy Cancelled/ })).toBeVisible()
  await expect(detail(page).getByRole('button', { name: 'Create retry' })).toBeVisible()
})

test('incident acknowledgment and operator recovery resolve a failed rollback', async ({ page }) => {
  await page.goto('/operations')
  await page.getByRole('button', { name: 'Simulate incident' }).click()
  await page.getByRole('button', { name: 'Run incident scenario' }).click()
  await inspectState(page, 'Failed')
  await detail(page).getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('link', { name: 'Operations', exact: true }).click()
  await page.getByRole('button', { name: /^Rollback failure/ }).click()
  const incident = page.getByRole('dialog', { name: 'Rollback failure' })
  await incident.getByRole('button', { name: 'Acknowledge' }).click()
  await expect(incident.locator('.detail-status')).toContainText('Acknowledged')
  await incident.getByRole('button', { name: 'Verify recovery' }).click()
  await expect(incident.locator('.detail-status')).toContainText('Resolved')
  await expect(incident.getByText('Previous workload is healthy.')).toBeVisible()
})

test('versioned drafts survive browser reload', async ({ page }) => {
  await page.goto('/releases')
  const form = await openCreate(page)
  await form.getByLabel('Version').fill('1.6.7')
  await form.getByRole('button', { name: 'Create draft' }).click()
  await inspectState(page, 'Draft')
  await page.reload()
  await page.getByRole('button', { name: /v1.6.7/ }).click()
  await inspectState(page, 'Draft')
})

test('engineering CI links to the requested repository and pipeline stages are selectable', async ({ page }) => {
  await page.goto('/pipelines')
  await expect(page.getByRole('link', { name: 'GitHub Actions' })).toHaveAttribute('href', 'https://github.com/gargparth2003/shipyard08/actions')
  await page.getByRole('button', { name: /Security Passed/ }).click()
  await expect(page.getByText('Mandatory workload policies passed.', { exact: true })).toBeVisible()
})

test('mobile navigation reaches five pages and can run a release', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  for (const [, title] of paths) {
    await page.getByRole('button', { name: 'Open navigation' }).click()
    await page.getByRole('dialog').getByRole('link', { name: title, exact: true }).click()
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
  }
  await page.getByRole('button', { name: 'Run sample pipeline' }).click()
  await inspectState(page, 'Completed')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('keyboard opens the release form and dismisses the approval dialog with focus restored', async ({ page }) => {
  await page.goto('/')
  const create = page.getByRole('button', { name: 'Create release', exact: true })
  await create.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Create release' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(create).toBeFocused()
  await page.getByRole('button', { name: /Blue-green promotion/ }).click()
  await inspectState(page, 'Awaiting approval')
  const approve = detail(page).getByRole('button', { name: 'Approve promotion' })
  await approve.focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await expect(approve).toBeFocused()
})

test('malformed import gives a validation error and preserves the workspace', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Workspace data' }).click()
  const workspace = page.getByRole('dialog', { name: 'Workspace data' })
  await workspace.getByRole('button', { name: 'Import session', exact: true }).click()
  await workspace.getByLabel('Session JSON').fill('{malformed')
  await workspace.getByRole('button', { name: 'Import and replace session' }).click()
  await expect(workspace.getByRole('alert')).toContainText('invalid JSON')
  await workspace.getByRole('button', { name: 'Close dialog' }).click()
  await expect(page.getByRole('button', { name: 'Run a release' })).toBeEnabled()
})

test('release notes render as text and the browser sends only same-origin requests', async ({ page }) => {
  const thirdParty: string[] = []
  let origin = ''
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    const url = new URL(request.url())
    origin ||= url.origin
    if (url.origin !== origin) thirdParty.push(url.origin)
  })
  await page.goto('/releases')
  const form = await openCreate(page)
  await form.getByLabel('Release notes').fill('<b>Sample notes</b>')
  await form.getByRole('button', { name: 'Create draft' }).click()
  await expect(detail(page).getByText('<b>Sample notes</b>', { exact: true })).toBeVisible()
  expect(thirdParty).toEqual([])
  expect(errors).toEqual([])
})

test('axe covers all five pages and core modal surfaces', async ({ page }) => {
  for (const [path, title] of paths) {
    await page.goto(path)
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) }))).toEqual([])
  }
  await page.goto('/releases')
  await openCreate(page)
  expect((await new AxeBuilder({ page }).analyze()).violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) }))).toEqual([])
  await page.goto('/')
  await page.getByRole('button', { name: /Blue-green promotion/ }).click()
  await inspectState(page, 'Awaiting approval')
  await detail(page).getByRole('button', { name: 'Approve promotion' }).click()
  expect((await new AxeBuilder({ page }).analyze()).violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) }))).toEqual([])
})

for (const width of [1440, 1280, 1024, 768, 390, 360]) {
  test(`all primary routes fit the ${width}px viewport`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    for (const [path, title] of paths) {
      await page.goto(path)
      await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth), title).toBe(width)
    }
    expect(errors).toEqual([])
  })
}

test('configuration incident recovery reconciles the environment', async ({ page }) => {
  await page.goto('/operations')
  await page.getByRole('button', { name: 'Simulate incident' }).click()
  await page.getByRole('combobox', { name: 'Incident scenario', exact: true }).selectOption('drift')
  await page.getByRole('button', { name: 'Run incident scenario' }).click()
  const dialog = page.getByRole('dialog', { name: 'Configuration drift' })
  await expect(dialog.locator('.detail-status')).toContainText('Open')
  await dialog.getByRole('button', { name: 'Verify recovery' }).click()
  await expect(dialog.locator('.detail-status')).toContainText('Resolved')
  await expect(dialog.getByText('Configuration drift reconciled and verified.')).toBeVisible()
})
