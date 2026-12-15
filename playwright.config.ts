import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests: every package's `e2e` folder, in the three engines.
 *
 * Playwright Test runs beside Vitest (vp test) on purpose: these tests need pages with scripts
 * turned off and media features emulated per test, which Vitest's browser mode cannot do because
 * it runs the tests inside the page.
 */
export default defineConfig({
  testMatch: '**/e2e/**/*.spec.ts',
  reporter: 'list',
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        // Headless Firefox on a GPU-less runner turns WebGL off; this probe checks whether forcing it helps.
        launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.enable-webgl2': true } },
      },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
