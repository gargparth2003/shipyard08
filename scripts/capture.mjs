import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const origin = process.env.SHIPYARD_TEST_URL ?? 'http://127.0.0.1:4173'
const output = process.env.SHIPYARD_SCREENSHOTS ?? 'docs/evidence/screenshots'
await mkdir(output, { recursive: true })
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', entry => { if (entry.type() === 'error') errors.push(entry.text()) })
  const capture = (name, options = {}) => page.screenshot({ path: `${output}/${name}.png`, animations: 'disabled', ...options })
  const detail = () => page.getByRole('dialog', { name: /^Release v/ })
  const state = value => detail().locator('.detail-status').getByText(value, { exact: true }).waitFor()
  await page.goto(origin)
  await page.getByRole('heading', { name: 'Overview', level: 1 }).waitFor()
  await capture('overview')
  await page.getByRole('button', { name: 'Create release', exact: true }).click()
  await page.getByRole('dialog', { name: 'Create release' }).waitFor()
  await capture('release-creation')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Run a release' }).click()
  await detail().getByText(/Readiness verified for/).first().waitFor()
  await capture('rolling-execution')
  await state('Completed')
  await detail().getByRole('button', { name: 'Close dialog' }).click()

  await page.goto(origin)
  await page.getByRole('button', { name: /Canary rollback/ }).click()
  await state('Rolled back')
  await capture('canary-rollback')
  await detail().getByRole('button', { name: 'Close dialog' }).click()

  await page.goto(origin)
  await page.getByRole('button', { name: /Blue-green promotion/ }).click()
  await state('Awaiting approval')
  await capture('blue-green-promotion')
  await detail().getByRole('button', { name: 'Approve promotion' }).click()
  await page.getByRole('button', { name: 'Confirm approval' }).click()
  await state('Completed')
  await capture('blue-green-switched')

  await page.goto(`${origin}/infrastructure?tab=gitops`)
  await page.getByLabel('Active environment').selectOption('development')
  await page.getByLabel('Drift type').selectOption('configuration')
  await page.getByRole('button', { name: 'Simulate drift' }).click()
  await page.getByText('Out of sync', { exact: true }).waitFor()
  await capture('gitops-drift')

  await page.goto(`${origin}/operations`)
  await page.getByRole('button', { name: /^Elevated error rate/ }).first().click()
  await page.getByRole('heading', { name: 'Incident timeline' }).waitFor()
  await capture('incident-timeline')

  await page.goto(`${origin}/pipelines`)
  await page.getByRole('heading', { name: 'Verified engineering CI' }).waitFor()
  await capture('pipelines')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(origin)
  await page.getByRole('heading', { name: 'Overview', level: 1 }).waitFor()
  await capture('mobile')

  if (process.env.SHIPYARD_TIMINGS_PATH) {
    const runs = await page.evaluate(() => {
      const session = JSON.parse(sessionStorage.getItem('shipyard08:session:1') ?? '{}')
      return session.releases.filter(release => !release.sample && release.started !== undefined && release.ended !== undefined)
        .map(release => ({
          version: release.input.version,
          strategy: release.input.strategy,
          state: release.state,
          durationMs: release.ended - release.started,
          recoveryMs: release.recoveredIn,
          observedSamples: release.telemetry.length,
        }))
    })
    await writeFile(process.env.SHIPYARD_TIMINGS_PATH, JSON.stringify({
      measuredAt: new Date().toISOString(), url: origin, browser: browser.version(),
      scope: 'One browser demonstration per strategy, with 150 ms ticks and operator approval delay where applicable.',
      runs, browserErrors: errors,
    }, null, 2) + '\n')
  }
  if (errors.length) throw new Error(`Browser console errors: ${errors.join('; ')}`)

  if (process.env.SHIPYARD_SOCIAL_PREVIEW === '1') {
    const screenshot = (await readFile(`${output}/overview.png`)).toString('base64')
    const logo = (await readFile('public/shipyard.svg')).toString('base64')
    await page.setViewportSize({ width: 1200, height: 630 })
    await page.setContent(`<!doctype html><html lang="en"><head><title>Shipyard / 08</title><style>
      *{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#eaf1ff;color:#173268}
      main{display:grid;grid-template-columns:350px 1fr;align-items:center;gap:34px;padding:54px;height:630px;background-image:linear-gradient(#a5b9ea45 1px,transparent 1px),linear-gradient(90deg,#a5b9ea45 1px,transparent 1px);background-size:26px 26px}
      .logo{width:74px;height:74px}h1{font-size:66px;letter-spacing:-4px;line-height:1;margin:15px 0 16px}p{font-size:22px;line-height:1.35;color:#334f81;margin:0}.author{margin-top:28px;font-size:15px;font-weight:650}.shot{width:100%;border:1px solid #aabde6;border-radius:13px;box-shadow:0 18px 42px #1d3d8232;display:block}
    </style></head><body><main><div><img class="logo" src="data:image/svg+xml;base64,${logo}" alt=""><h1>Shipyard / 08</h1><p>Build. Deploy.<br>Observe. Recover.</p><p class="author">Release engineering by Parth Garg</p></div><img class="shot" src="data:image/png;base64,${screenshot}" alt="Shipyard overview screenshot"></main></body></html>`)
    await page.screenshot({ path: 'public/social-preview.png' })
  }
} finally {
  await browser.close()
}
