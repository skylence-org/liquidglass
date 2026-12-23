import { join } from 'node:path'

import { describe, expect, it } from 'vite-plus/test'

import { findWaits, isTestFile, scan } from './test-waits.ts'

const lines = (...rows: string[]): string => rows.join('\n')

describe('real-time waits in tests', () => {
  it('flags waitForTimeout and a setTimeout with a delay', () => {
    const found = findWaits('a.spec.ts', lines('await page.waitForTimeout(250)', 'setTimeout(done, 50)'))
    expect(found.map((w) => w.line)).toEqual([1, 2])
  })

  it('flags a setTimeout whose delay is on a later line', () => {
    expect(findWaits('a.spec.ts', lines('setTimeout(() => {', '  done()', '}, 300)'))).toHaveLength(1)
  })

  it('reads the delay of the setTimeout, not a 0 in or after it', () => {
    const source = lines('setTimeout(() => r(1, 0), 50)', 'setTimeout(done, 50); r(1, 0)')
    expect(findWaits('a.spec.ts', source)).toHaveLength(2)
  })

  it('leaves the test limit, a delay of 0, comments and other names alone', () => {
    const source = lines(
      'test.setTimeout(60_000)',
      'testInfo.setTimeout(60_000)',
      'setTimeout(resolve, 0)',
      'setTimeout(() => r(1), 0)',
      'setTimeout(() => done(at(1)), 0)',
      '// setTimeout(done, 50) is what this replaced',
      ' * waitForTimeout( is banned',
      'await waitForTimeoutHelper()',
    )
    expect(findWaits('a.spec.ts', source)).toEqual([])
  })

  it('accepts a reason on the line, or in the comment lines just above it', () => {
    const source = lines(
      'await page.waitForTimeout(300) // real-time: the light eases on the browser clock',
      '// real-time: the type-ahead buffer runs out after 500 ms',
      '// oxlint-disable-next-line no-await-in-loop',
      'await page.waitForTimeout(600)',
    )
    expect(findWaits('a.spec.ts', source)).toEqual([])
  })

  it('takes a page-clock reason for a timer the test owns', () => {
    expect(findWaits('a.spec.ts', lines('// page-clock: paused, stepped by run()', 'setTimeout(done, 300)'))).toEqual(
      [],
    )
  })

  it('wants a reason, and one that is above the wait, not above a line of code', () => {
    const source = lines(
      '// real-time:',
      'await page.waitForTimeout(300)',
      '// real-time: a reason for the line below, not the one after it',
      'const x = 1',
      'await page.waitForTimeout(300)',
    )
    expect(findWaits('a.spec.ts', source).map((w) => w.line)).toEqual([2, 5])
  })

  it('gives no pass to a wait in a helper that takes its delay: its reason would cover every call', () => {
    const source = lines(
      'const sleep = (ms: number): Promise<void> =>',
      '  new Promise((done) => {',
      '    // real-time: the layers answer on timers of their own',
      '    setTimeout(done, ms)',
      '  })',
      'function pause(delay: number): void {',
      '  setTimeout(noop, delay) // real-time: any reason',
      '}',
    )
    expect(findWaits('a.test.ts', source).map((w) => w.line)).toEqual([4, 7])
  })

  it('takes a reason for a delay that is a constant of the file', () => {
    const source = lines('const SHOWN = 300', '// real-time: shown this long', 'setTimeout(done, SHOWN)')
    expect(findWaits('a.spec.ts', source)).toEqual([])
  })

  it('looks in the helpers of the tests too, and not in the library beside them', () => {
    expect(isTestFile('packages/core/e2e/backdrop-page.ts')).toBe(true)
    expect(isTestFile('packages/vue/test/mount.ts')).toBe(true)
    expect(isTestFile('packages/react/src/test-helpers.ts')).toBe(true)
    expect(isTestFile('examples/smoke/smoke.spec.ts')).toBe(true)
    expect(isTestFile('packages/core/src/slide-input.ts')).toBe(false)
    expect(isTestFile('tools/test-waits.ts')).toBe(false)
    expect(isTestFile('tools/test-waits.test.ts')).toBe(false)
  })

  it('finds none in the repository, so a new one has to say why it is real', () => {
    expect(scan(join(import.meta.dirname, '..'))).toEqual([])
  })
})
