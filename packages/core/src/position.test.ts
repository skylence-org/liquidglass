import { describe, expect, it } from 'vite-plus/test'

import { place, type Box } from './position.ts'

const view = { width: 800, height: 600 }
const size = { width: 200, height: 100 }
/** A 100 x 40 anchor, its top left at 350, 280: in the middle of the window. */
const middle: Box = { left: 350, top: 280, width: 100, height: 40 }

describe('place', () => {
  it('lies below the anchor by default, centred on it, 8 px clear', () => {
    const spot = place(middle, size, view)
    expect(spot).toMatchObject({ x: 300, y: 328, side: 'bottom', align: 'center' })
  })

  it('lines up with the start or the end of the anchor, moved by alignOffset', () => {
    expect(place(middle, size, view, { align: 'start' }).x).toBe(350)
    expect(place(middle, size, view, { align: 'end' }).x).toBe(250)
    expect(place(middle, size, view, { align: 'start', alignOffset: 12 }).x).toBe(362)
    expect(place(middle, size, view, { align: 'end', alignOffset: 12 }).x).toBe(238)
  })

  it('swaps start and end along a row of text that runs right to left', () => {
    expect(place(middle, size, view, { align: 'start', rtl: true })).toMatchObject({ x: 250, align: 'end' })
    // (Beside the anchor, start is the top whatever the direction.)
    expect(place(middle, size, view, { side: 'right', align: 'start', rtl: true }).y).toBe(280)
  })

  it('lies on each side, with the gap between', () => {
    expect(place(middle, size, view, { side: 'top', sideOffset: 10 })).toMatchObject({ y: 170, side: 'top' })
    expect(place(middle, size, view, { side: 'right', sideOffset: 10 })).toMatchObject({ x: 460, y: 250 })
    expect(place(middle, size, view, { side: 'left', sideOffset: 10 })).toMatchObject({ x: 140, y: 250 })
  })

  it('flips to the other side when it does not fit and there is more room there', () => {
    const low: Box = { left: 350, top: 540, width: 100, height: 40 }
    expect(place(low, size, view)).toMatchObject({ side: 'top', y: 432 })
    // Too tall for either side: it goes to the one with more room (264 above, 254 below).
    const lower: Box = { left: 350, top: 290, width: 100, height: 40 }
    expect(place(lower, { width: 200, height: 500 }, view, { side: 'bottom' }).side).toBe('top')
    expect(place(low, size, view, { flip: false }).side).toBe('bottom')
  })

  it('slides along the edge to stay inside the window, padding clear', () => {
    const corner: Box = { left: 760, top: 10, width: 30, height: 30 }
    expect(place(corner, size, view).x).toBe(592)
    const start: Box = { left: 0, top: 10, width: 30, height: 30 }
    expect(place(start, size, view).x).toBe(8)
  })

  it('says how much room it has to grow into', () => {
    expect(place(middle, size, view).availableHeight).toBe(600 - 320 - 8 - 8)
    expect(place(middle, size, view, { side: 'top' }).availableHeight).toBe(280 - 8 - 8)
    expect(place(middle, size, view, { side: 'right' }).availableHeight).toBe(584)
  })

  it('lies over the anchor: from its edge, or round its middle', () => {
    expect(place(middle, size, view, { over: 'edge', align: 'start' })).toMatchObject({ x: 350, y: 280 })
    expect(place(middle, size, view, { over: 'edge', side: 'top', align: 'start' })).toMatchObject({ y: 220 })
    expect(place(middle, size, view, { over: 'center' })).toMatchObject({ x: 300, y: 250 })
  })

  it('puts the origin of its growth at the anchor', () => {
    expect(place(middle, size, view, { align: 'start' }).origin).toEqual({ x: 50, y: -8 })
    expect(place(middle, size, view, { side: 'top', align: 'start' }).origin).toEqual({ x: 50, y: 108 })
    expect(place(middle, size, view, { over: 'center' }).origin).toEqual({ x: 100, y: 50 })
  })
})
