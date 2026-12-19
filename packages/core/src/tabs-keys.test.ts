import { describe, expect, it } from 'vite-plus/test'

import { moveTo } from './tabs-keys.ts'

const all = [true, true, true]

describe('moveTo', () => {
  it('moves along a horizontal list with the arrows, and wraps', () => {
    expect(moveTo('ArrowRight', 0, all, 'horizontal', false)).toBe(1)
    expect(moveTo('ArrowLeft', 1, all, 'horizontal', false)).toBe(0)
    expect(moveTo('ArrowRight', 2, all, 'horizontal', false)).toBe(0)
    expect(moveTo('ArrowLeft', 0, all, 'horizontal', false)).toBe(2)
  })

  it('swaps the arrows in a right-to-left list', () => {
    expect(moveTo('ArrowLeft', 0, all, 'horizontal', true)).toBe(1)
    expect(moveTo('ArrowRight', 0, all, 'horizontal', true)).toBe(2)
  })

  it('moves along a vertical list with up and down only', () => {
    expect(moveTo('ArrowDown', 0, all, 'vertical', false)).toBe(1)
    expect(moveTo('ArrowUp', 0, all, 'vertical', false)).toBe(2)
    expect(moveTo('ArrowRight', 0, all, 'vertical', false)).toBeNull()
    expect(moveTo('ArrowDown', 0, all, 'horizontal', false)).toBeNull()
  })

  it('goes to the first and last with Home and End', () => {
    expect(moveTo('Home', 2, all, 'horizontal', false)).toBe(0)
    expect(moveTo('End', 0, all, 'vertical', false)).toBe(2)
  })

  it('skips disabled tabs, also at the ends', () => {
    const some = [false, true, false, true]
    expect(moveTo('ArrowRight', 1, some, 'horizontal', false)).toBe(3)
    expect(moveTo('ArrowRight', 3, some, 'horizontal', false)).toBe(1)
    expect(moveTo('Home', 3, some, 'horizontal', false)).toBe(1)
    expect(moveTo('End', 1, some, 'horizontal', false)).toBe(3)
  })

  it('starts from the first or the last when no tab is current', () => {
    expect(moveTo('ArrowRight', -1, all, 'horizontal', false)).toBe(0)
    expect(moveTo('ArrowLeft', -1, all, 'horizontal', false)).toBe(2)
  })

  it('is null for other keys, and when nothing can be reached', () => {
    expect(moveTo('a', 0, all, 'horizontal', false)).toBeNull()
    expect(moveTo('ArrowRight', 0, [false, false], 'horizontal', false)).toBeNull()
    expect(moveTo('ArrowRight', 0, [], 'horizontal', false)).toBeNull()
  })

  it('stays put when it is the only tab that can be reached', () => {
    expect(moveTo('ArrowRight', 1, [false, true], 'horizontal', false)).toBe(1)
  })
})
