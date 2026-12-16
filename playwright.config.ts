import { mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { defineConfig, devices } from '@playwright/test'

/**
 * On macOS 27, Playwright's Firefox reads ~/Library/Application Support/Firefox before its own
 * profile, and macOS denies it that folder; Firefox then says "Could not find profile folder" and
 * exits. An empty stand-in home folder avoids it (microsoft/playwright#42768).
 */
const firefoxHome = process.platform === 'darwin' ? join(tmpdir(), 'liquidglass-firefox-home') : undefined
if (firefoxHome !== undefined) mkdirSync(firefoxHome, { recursive: true })

/**
 * Browser tests: every package's `e2e` folder, in the three engines.
 *
 * Playwright Test runs beside Vitest (vp test) on purpose: these tests need pages with scripts
 * turned off and media features emulated per test, which Vitest's browser mode cannot do because
 * it runs the tests inside the page.
 *
 * Headless Firefox on a GPU-less Linux runner has no WebGL; with a window under a virtual display
 * (CI sets PW_FIREFOX_HEADED=1 and runs the tests in xvfb-run) it gets WebGL2 from Mesa.
 *
 * CI has no GPU: WebGL runs on a software GPU that costs CPU per pixel, so pages are 800 × 600 (the
 * scenes fit in 420 × 420). Chromium is left to pick its own software path: forcing ANGLE with
 * SwiftShader changed the pressed glass by up to 11 of 255 against the reference picture.
 */
const viewport = { width: 800, height: 600 }
const ci = process.env['CI'] !== undefined && process.env['CI'] !== ''

export default defineConfig({
  testMatch: '**/e2e/**/*.spec.ts',
  // CI: a .only left in a spec fails the run instead of silently skipping the rest. One retry, and
  // a retried test leaves a trace; a test that failed and then passed shows in the job summary
  // (tools/flaky-summary.ts reads the JSON report), because a retry alone would hide the flake.
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  reporter: ci ? [['list'], ['github'], ['json', { outputFile: 'playwright-report/report.json' }]] : 'list',
  use: { trace: 'on-first-retry' },
  projects: [
    {
      name: 'chromium',
      // One worker runs the tests, so this only changes how `--shard` cuts them: by test, not by file. By file,
      // interactive.spec.ts (a third of the run) left one shard at 220 s and another at 60 s.
      fullyParallel: true,
      use: {
        ...devices['Desktop Chrome'],
        viewport,
      },
    },
    {
      name: 'firefox',
      use: {
        ...devices['Desktop Firefox'],
        viewport,
        headless: process.env['PW_FIREFOX_HEADED'] !== '1',
        launchOptions: firefoxHome === undefined ? {} : { env: { ...process.env, CFFIXED_USER_HOME: firefoxHome } },
      },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport } },
  ],
})
