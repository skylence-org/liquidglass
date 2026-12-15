import { defineConfig, devices } from '@playwright/test'

/** Browser tests: every package's `e2e` folder, in the three engines. */
export default defineConfig({
  testMatch: '**/e2e/**/*.spec.ts',
  reporter: 'list',
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
