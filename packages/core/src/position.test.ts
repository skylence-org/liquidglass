import { describe, expect, it } from 'vite-plus/test'

import { place, unswollen, type Box } from './position.ts'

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

describe('unswollen', () => {
  /** What the glass does to a host on hover: CSS `scale` about its centre, and `translate` for a pull. */
  const rest: Box = { left: 100, top: 50, width: 100, height: 40 }
  const origin = { x: 50, y: 20 }

  it('is the box itself when nothing scales or moves it', () => {
    expect(unswollen(rest, { scale: { x: 1, y: 1 }, translate: { x: 0, y: 0 }, origin })).toEqual(rest)
  })

  it('takes a scale about the centre off: the layout box, not the swollen one', () => {
    const swollen: Box = { left: 98.5, top: 49.4, width: 103, height: 41.2 }
    const box = unswollen(swollen, { scale: { x: 1.03, y: 1.03 }, translate: { x: 0, y: 0 }, origin })
    expect(box.left).toBeCloseTo(100, 6)
    expect(box.top).toBeCloseTo(50, 6)
    expect(box.width).toBeCloseTo(100, 6)
    expect(box.height).toBeCloseTo(40, 6)
  })

  it('takes a scale about another origin and a translate off', () => {
    // Scaled 1.1 about the top left corner, then moved by 3, -2.
    const swollen: Box = { left: 103, top: 48, width: 110, height: 44 }
    const box = unswollen(swollen, { scale: { x: 1.1, y: 1.1 }, translate: { x: 3, y: -2 }, origin: { x: 0, y: 0 } })
    expect(box.left).toBeCloseTo(100, 6)
    expect(box.top).toBeCloseTo(50, 6)
    expect(box.width).toBeCloseTo(100, 6)
    expect(box.height).toBeCloseTo(40, 6)
  })

  it("takes both off where something round the host scales it: they count in the host's own px", () => {
    // The host at 100, 50 laid out 100 x 40, all of it drawn twice as large; swollen 1.1 about its centre, pulled by 3, -2.
    const swollen: Box = { left: 96, top: 42, width: 220, height: 88 }
    const box = unswollen(swollen, { scale: { x: 1.1, y: 1.1 }, translate: { x: 3, y: -2 }, origin }, 2)
    expect(box.left).toBeCloseTo(100, 6)
    expect(box.top).toBeCloseTo(50, 6)
    expect(box.width).toBeCloseTo(200, 6)
    expect(box.height).toBeCloseTo(80, 6)
  })

  it('gives an element inside the host its own place back', () => {
    // An item 20 px in from the host's left edge, 30 wide: swollen 1.1 about the host's centre at 150, 70.
    const item: Box = { left: 117, top: 48, width: 33, height: 44 }
    const host: Box = { left: 95, top: 48, width: 110, height: 44 }
    const box = unswollen(item, { scale: { x: 1.1, y: 1.1 }, translate: { x: 0, y: 0 }, origin }, 1, host)
    expect(box.left).toBeCloseTo(120, 6)
    expect(box.top).toBeCloseTo(50, 6)
    expect(box.width).toBeCloseTo(30, 6)
    expect(box.height).toBeCloseTo(40, 6)
  })
})
