import { describe, expect, it } from 'vite-plus/test'

import { keysOf, stepTo } from './button-group-dom.ts'

describe('keysOf', () => {
  it('moves along the row with the arrows of the text direction, and down a column whatever it is', () => {
    expect(keysOf(false, false)).toEqual({ next: 'ArrowRight', previous: 'ArrowLeft' })
    expect(keysOf(false, true)).toEqual({ next: 'ArrowLeft', previous: 'ArrowRight' })
    expect(keysOf(true, false)).toEqual({ next: 'ArrowDown', previous: 'ArrowUp' })
    expect(keysOf(true, true)).toEqual({ next: 'ArrowDown', previous: 'ArrowUp' })
  })
})

describe('stepTo', () => {
  const row = keysOf(false, false)

  it('steps to the next and the previous item', () => {
    expect(stepTo('ArrowRight', row, 0, 3, true)).toBe(1)
    expect(stepTo('ArrowLeft', row, 2, 3, true)).toBe(1)
  })

  it('goes to the first and the last with Home and End', () => {
    expect(stepTo('Home', row, 2, 3, false)).toBe(0)
    expect(stepTo('End', row, 0, 3, false)).toBe(2)
  })

  it('wraps past the ends with loop, and stays at the end without', () => {
    expect(stepTo('ArrowRight', row, 2, 3, true)).toBe(0)
    expect(stepTo('ArrowLeft', row, 0, 3, true)).toBe(2)
    expect(stepTo('ArrowRight', row, 2, 3, false)).toBe(2)
    expect(stepTo('ArrowLeft', row, 0, 3, false)).toBe(0)
  })

  it('leaves the other keys, and a group with nothing to reach, alone', () => {
    expect(stepTo('ArrowDown', row, 0, 3, true)).toBe(-1)
    expect(stepTo('a', row, 0, 3, true)).toBe(-1)
    expect(stepTo('ArrowRight', row, 0, 0, true)).toBe(-1)
  })

  it('keeps a single item where it is', () => {
    expect(stepTo('ArrowRight', row, 0, 1, true)).toBe(0)
  })
})
