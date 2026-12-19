import { describe, expect, it } from 'vite-plus/test'

import { neighbourOf, type AccordionEntry } from './accordion-options.ts'

const entries = (...disabled: boolean[]): AccordionEntry[] =>
  disabled.map((d, i) => ({ value: String(i), disabled: d }))

describe('neighbourOf', () => {
  it('finds the item above and below the open one', () => {
    const list = entries(false, false, false)
    expect(neighbourOf(list, ['1'], -1)?.value).toBe('0')
    expect(neighbourOf(list, ['1'], 1)?.value).toBe('2')
  })

  it('has none past the ends, and none while nothing is open', () => {
    const list = entries(false, false)
    expect(neighbourOf(list, ['0'], -1)).toBeUndefined()
    expect(neighbourOf(list, ['1'], 1)).toBeUndefined()
    expect(neighbourOf(list, [], 1)).toBeUndefined()
  })

  it('skips a disabled item, and has none when only disabled ones are left', () => {
    expect(neighbourOf(entries(false, true, false), ['0'], 1)?.value).toBe('2')
    expect(neighbourOf(entries(false, true, true), ['0'], 1)).toBeUndefined()
  })

  it('reaches items that were given no value: they are their index (their review 21 dropped them)', () => {
    // The item's own name is its place when it has none (accordion.ts, #valueOf): every item is in the list.
    expect(neighbourOf(entries(false, false), ['0'], 1)).toEqual({ value: '1', disabled: false })
  })
})
