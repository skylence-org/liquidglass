import { defineConfig, devices } from '@playwright/test'

/**
 * The smoke tests of the example apps, run against their production builds: `npm run test:examples`
 * from the repository root, after `npm run build` and the build of every app (examples/README.md).
 * Playwright starts each app, one project per app; the environment variable EXAMPLE (the name of an
 * app's folder) runs one of them alone, as CI does.
 * Kept apart from the root config on purpose: those tests run in three engines against pages the
 * tests serve themselves, and these run in Chromium against a server.
 *
 * One worker, as in the root config: on a software GPU each page's WebGL takes a core.
 */
const ci = process.env['CI'] !== undefined && process.env['CI'] !== ''

const apps = {
  next: { port: 3101, command: 'npx next start --port 3101' },
  nuxt: { port: 3102, command: 'node .output/server/index.mjs' },
  sveltekit: { port: 3103, command: 'node build' },
  angular: { port: 3104, command: 'node dist/server/server.mjs' },
  solidstart: { port: 3105, command: 'node .output/server/index.mjs' },
  astro: { port: 3106, command: 'node dist/server/entry.mjs' },
}
const only = process.env['EXAMPLE']
const chosen = Object.entries(apps).filter(([name]) => only === undefined || only === '' || only === name)

export default defineConfig({
  testDir: './smoke',
  forbidOnly: ci,
  retries: ci ? 1 : 0,
  workers: 1,
  // (tools/flaky-summary.ts reads the JSON report: a test that passed on its retry shows in the job summary.)
  reporter: ci ? [['list'], ['github'], ['json', { outputFile: 'playwright-report/report.json' }]] : 'list',
  use: { trace: 'on-first-retry' },
  projects: chosen.map(([name, app]) => ({
    name,
    // smoke.spec.ts is every app's; a spec named after an app is that app's alone.
    testMatch: ['smoke.spec.ts', `${name}.spec.ts`],
    use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${app.port}` },
  })),
  webServer: chosen.map(([name, app]) => ({
    command: app.command,
    cwd: name,
    url: `http://localhost:${app.port}`,
    env: { PORT: String(app.port), NEXT_TELEMETRY_DISABLED: '1' },
    reuseExistingServer: !ci,
    timeout: 60_000,
  })),
})
