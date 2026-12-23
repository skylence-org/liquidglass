import { describe, expect, it } from 'vite-plus/test'

import type { Report } from './flaky-summary.ts'
import { cutOf, playwrightTallies, select, summaryOf, vitestTallies } from './repeat.ts'

const CARD = "import x\n\ntest.skip(({ browserName }) => browserName !== 'chromium', 'Chromium only')\n"
const TEXTS: Record<string, string> = {
  'packages/vue/e2e/card.spec.ts': CARD,
  // One test of it skips itself: the others run everywhere.
  'packages/core/e2e/badge.spec.ts': "  test.skip(({ browserName }) => browserName !== 'chromium', 'pictures')\n",
}
const pr = (...files: string[]) => select(files, 'pull_request', (file) => TEXTS[file] ?? '')

describe('select', () => {
  it('gives an e2e spec to each engine it runs in', () => {
    expect(pr('packages/core/e2e/badge.spec.ts', 'packages/vue/e2e/card.spec.ts').jobs).toEqual([
      { engine: 'chromium', files: 'packages/core/e2e/badge.spec.ts packages/vue/e2e/card.spec.ts' },
      { engine: 'firefox', files: 'packages/core/e2e/badge.spec.ts' },
      { engine: 'webkit', files: 'packages/core/e2e/badge.spec.ts' },
    ])
    expect(pr('packages/vue/e2e/card.spec.ts').jobs.map(({ engine }) => engine)).toEqual(['chromium'])
  })

  it('gives every Vitest file to one job', () => {
    const files = [
      'packages/core/src/look.test.ts',
      'packages/react/src/card.test.tsx',
      'packages/svelte/test/card.browser.test.ts',
      'tools/affected.test.ts',
    ]
    expect(pr(...files)).toEqual({ jobs: [{ engine: 'vitest', files: files.join(' ') }], smoke: false })
  })

  it('leaves out what is no test file: sources, helpers, pages', () => {
    expect(
      pr('packages/core/src/glass.ts', 'packages/core/e2e/skip-draws.ts', 'packages/vue/test/support.ts', 'README.md'),
    ).toEqual({ jobs: [], smoke: false })
  })

  it("says when the example apps' smoke tests change: the apps' jobs repeat them", () => {
    expect(pr('examples/smoke/smoke.spec.ts')).toEqual({ jobs: [], smoke: true })
  })

  it('repeats nothing off a pull request', () => {
    for (const event of ['merge_group', 'push', 'workflow_dispatch'])
      expect(select(['tools/affected.test.ts', 'examples/smoke/smoke.spec.ts'], event, () => '')).toEqual({
        jobs: [],
        smoke: false,
      })
  })
})

const run = (status: string, expectedStatus = 'passed') => ({
  status,
  expectedStatus,
  projectName: 'firefox',
  results: [],
})
const spec = (title: string, line: number, statuses: string[], expectedStatus?: string) => ({
  title,
  file: 'a.spec.ts',
  line,
  tests: statuses.map((status) => run(status, expectedStatus)),
})
const five = (status: string): string[] => Array.from({ length: 5 }, () => status)

const report: Report = {
  suites: [
    {
      title: 'a.spec.ts',
      file: 'a.spec.ts',
      specs: [
        spec('holds', 1, five('expected')),
        spec('one in five', 2, ['expected', 'expected', 'unexpected', 'expected', 'expected']),
        spec('cut off', 3, ['expected', 'expected', 'skipped', 'skipped', 'skipped']),
        spec('not here', 4, five('skipped'), 'skipped'),
      ],
    },
  ],
}

describe('playwrightTallies', () => {
  it('counts the runs and the failures of each test, and leaves out one that skips itself', () => {
    expect(playwrightTallies(report)).toEqual([
      { title: 'holds', file: 'a.spec.ts:1', ran: 5, failed: 0 },
      { title: 'one in five', file: 'a.spec.ts:2', ran: 5, failed: 1 },
      { title: 'cut off', file: 'a.spec.ts:3', ran: 2, failed: 0 },
    ])
  })
})

/** A Vitest report of one run in which one test ended with this status. */
const round = (status: string) => ({
  testResults: [
    {
      name: '/repo/tools/a.test.ts',
      status,
      assertionResults: [
        { fullName: 'a holds', status: 'passed' },
        { fullName: 'a turns', status },
        { fullName: 'a waits', status: 'skipped' },
      ],
    },
  ],
})

describe('vitestTallies', () => {
  it('adds the runs of each test up over the reports', () => {
    expect(vitestTallies([round('passed'), round('failed'), round('passed')], '/repo')).toEqual([
      { title: 'a holds', file: 'tools/a.test.ts', ran: 3, failed: 0 },
      { title: 'a turns', file: 'tools/a.test.ts', ran: 3, failed: 1 },
    ])
  })

  it('counts a file that does not load', () => {
    const broken = { testResults: [{ name: '/repo/tools/b.test.ts', status: 'failed', assertionResults: [] }] }
    expect(vitestTallies([broken], '/repo')).toEqual([
      { title: 'the file itself', file: 'tools/b.test.ts', ran: 1, failed: 1 },
    ])
  })
})

describe('summaryOf', () => {
  it('names a test that failed one run of five, and a file the time limit cut off with the runs it had', () => {
    const tallies = playwrightTallies(report)
    expect(cutOf(tallies)).toEqual([{ file: 'a.spec.ts', ran: 2 }])
    const summary = summaryOf(tallies, cutOf(tallies), 'firefox')
    expect(summary).toContain('### Changed tests, 5 times (firefox): 1 failed, files cut off: 1')
    expect(summary).toContain('- `a.spec.ts:2` one in five: failed 1 of 5 runs')
    expect(summary).toContain('- `a.spec.ts`: 2 of 5 runs done')
    expect(summary).not.toContain('holds')
  })

  it('names a file that had no run at all', () => {
    expect(summaryOf([], [{ file: 'tools/a.test.ts', ran: 0 }], 'vitest')).toContain(
      '- `tools/a.test.ts`: 0 of 5 runs done',
    )
  })

  it('says so when none failed', () => {
    const summary = summaryOf([{ title: 'holds', file: 'a.spec.ts:1', ran: 5, failed: 0 }], [], 'vitest')
    expect(summary).toContain('### Changed tests, 5 times (vitest): none failed')
    expect(summary).not.toContain('cut off')
  })
})
