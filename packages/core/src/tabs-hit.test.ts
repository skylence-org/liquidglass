import { describe, expect, it } from 'vite-plus/test'

import { clampGoal, isColumn, nearest, type Spot } from './tabs-hit.ts'

const ROW: [Spot, Spot, Spot] = [
  { x: 30, y: 20, w: 60, h: 32 },
  { x: 100, y: 20, w: 60, h: 32 },
  { x: 170, y: 20, w: 60, h: 32 },
]
const COLUMN: [Spot, Spot, Spot] = [
  { x: 40, y: 20, w: 80, h: 32 },
  { x: 40, y: 60, w: 80, h: 32 },
  { x: 40, y: 100, w: 80, h: 32 },
]

describe('which tab a dragged lens is over', () => {
  it('knows a column from a row', () => {
    expect([isColumn(ROW), isColumn(COLUMN), isColumn(ROW.slice(0, 1))]).toEqual([false, true, false])
  })

  it('picks the nearest tab along a row', () => {
    expect(nearest(ROW, 120, 20, false)).toBe(ROW[1])
    expect(nearest(ROW, 1000, 20, false)).toBe(ROW[2])
    expect(nearest([], 0, 0, false)).toBeNull()
  })

  it('picks the nearest tab down a column, whatever x is', () => {
    expect(nearest(COLUMN, 900, 75, true)).toBe(COLUMN[1])
  })

  it('keeps a lens between the first and the last tab, on its own row', () => {
    const near = ROW[2]
    expect(clampGoal(false, ROW, near, { x: 400, y: 500 }, null)).toEqual({ x: 170, y: 20, w: 60, h: 32, r: null })
    expect(clampGoal(false, ROW, near, { x: -5, y: 0 }, 8)).toEqual({ x: 30, y: 20, w: 60, h: 32, r: 8 })
    const mid = COLUMN[1]
    expect(clampGoal(true, COLUMN, mid, { x: 0, y: 70 }, null)).toEqual({ x: 40, y: 70, w: 80, h: 32, r: null })
    expect(clampGoal(true, COLUMN, mid, { x: 0, y: 500 }, null).y).toBe(100)
  })
})
