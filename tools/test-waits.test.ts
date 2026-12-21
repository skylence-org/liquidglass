import { join } from 'node:path'

import { describe, expect, it } from 'vite-plus/test'

import { findWaits, scan } from './test-waits.ts'

const lines = (...rows: string[]): string => rows.join('\n')

describe('real-time waits in tests', () => {
  it('flags waitForTimeout and a setTimeout with a delay', () => {
    const found = findWaits('a.spec.ts', lines('await page.waitForTimeout(250)', 'setTimeout(done, 50)'))
    expect(found.map((w) => w.line)).toEqual([1, 2])
  })

  it('flags a setTimeout whose delay is on a later line', () => {
    expect(findWaits('a.spec.ts', lines('setTimeout(() => {', '  done()', '}, 300)'))).toHaveLength(1)
  })

  it('leaves the test limit, a delay of 0, comments and other names alone', () => {
    const source = lines(
      'test.setTimeout(60_000)',
      'setTimeout(resolve, 0)',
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

  it('finds none in the repository, so a new one has to say why it is real', () => {
    expect(scan(join(import.meta.dirname, '..'))).toEqual([])
  })
})
