import { describe, expect, it } from 'vitest'

import { LensState } from './tabs-lens.ts'
import { wayTo } from './tabs-slide.ts'

const from = { x: 20, y: 16, w: 40, h: 32, r: null }
const to = { x: 120, y: 16, w: 60, h: 32, r: null }

const placed = (): LensState => {
  const state = new LensState()
  state.place(from)
  return state
}

/** How far beside `from` the pill is one step on. */
const left = (state: LensState): string | undefined => /-?[\d.]+/u.exec(wayTo(state, from)[1]?.transform ?? '')?.[0]

describe('wayTo', () => {
  it('goes from the one box to the other, past it and back, and leaves the start as it was', () => {
    const start = placed()
    const way = wayTo(start, to)
    expect(way[0]).toEqual({ transform: 'translate(-90px, 0px)', width: '40px', height: '32px' })
    expect(way.at(-1)).toEqual({ transform: 'translate(0px, 0px)', width: '60px', height: '32px' })
    expect(Math.max(...way.map(({ width }) => Number(width.replace('px', ''))))).toBeGreaterThan(60)
    expect(start).toEqual(placed())
    // At 60 steps a second: over in well under two seconds.
    expect(way.length).toBeLessThan(100)
  })

  it('goes on at the speed it had', () => {
    const start = placed()
    start.x.v = 600
    expect(Number(left(placed()))).toBe(0)
    expect(Number(left(start))).toBeGreaterThan(5)
  })
})
