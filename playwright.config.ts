import { defineConfig, devices } from '@playwright/test'

const baseURL = process.env.SHIPYARD_TEST_URL ?? 'http://127.0.0.1:4173'
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  timeout: 40_000,
  workers: process.env.CI ? 2 : 3,
  use: { baseURL, trace: 'retain-on-failure', ...devices['Desktop Chrome'] },
  reporter: [['list'], ['json', { outputFile: 'test-results/playwright.json' }]],
  webServer: process.env.SHIPYARD_TEST_URL ? undefined : {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
