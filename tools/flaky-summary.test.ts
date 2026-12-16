import { describe, expect, it } from 'vite-plus/test'

import { flakyTests, summaryOf, type Report } from './flaky-summary.ts'

const test = (status: string, projectName = 'chromium', attempts = 1) => ({
  status,
  projectName,
  results: Array.from({ length: attempts }),
})

const report: Report = {
  suites: [
    {
      title: 'work.spec.ts',
      file: 'work.spec.ts',
      specs: [{ title: 'idle', file: 'work.spec.ts', line: 10, tests: [test('expected')] }],
      suites: [
        {
          title: 'drag',
          file: 'work.spec.ts',
          specs: [
            {
              title: 'settles',
              file: 'work.spec.ts',
              line: 216,
              tests: [test('flaky', 'webkit', 2), test('expected', 'chromium')],
            },
            { title: 'breaks', file: 'work.spec.ts', line: 300, tests: [test('unexpected', 'chromium', 2)] },
          ],
        },
      ],
    },
  ],
}

describe('flakyTests', () => {
  it('lists the tests that failed and then passed, nested titles included', () => {
    expect(flakyTests(report)).toEqual([
      { title: 'drag › settles', file: 'work.spec.ts:216', project: 'webkit', attempts: 2 },
    ])
  })

  it('finds none in a clean report or an empty one', () => {
    expect(flakyTests({ suites: [] })).toEqual([])
    expect(flakyTests({})).toEqual([])
  })
})

describe('summaryOf', () => {
  it('is empty without flaky tests', () => {
    expect(summaryOf([], 'chromium 1/3')).toBe('')
  })

  it('names each flaky test with its file and project', () => {
    const summary = summaryOf(flakyTests(report), 'webkit')
    expect(summary).toContain('Flaky tests (webkit): 1')
    expect(summary).toContain('`work.spec.ts:216` drag › settles (webkit, 2 attempts)')
  })
})
