import { describe, expect, it } from 'vite-plus/test'

import { Morph, ride, type Morphed } from './popup-morph.ts'

const button = { left: 250, top: 180, width: 116, height: 48 }
const body = { cx: 308, cy: 204, hx: 58, hy: 24 }
const surface = { left: 180, top: 110, width: 256, height: 188 }
const FRAME = 0.016

/** Runs it to its end, at most four seconds, and gives each frame's shape. */
function play(morph: Morph, open: boolean, tempo: 'default' | 'quick' = 'default', way: 1 | -1 = -1): Morphed[] {
  const shapes: Morphed[] = []
  for (let i = 0; i < 250; i++) {
    const moving = morph.step(FRAME, open, tempo)
    shapes.push(morph.shape(body, button, surface, 26, way))
    if (!moving) break
  }
  return shapes
}

describe('a button that becomes its surface', () => {
  it('is thrown first, then opens where it is, and lands on its box in the glass of the popup', () => {
    const shapes = play(new Morph(), true)
    // For the first tenth of a second only the throw: up, for a surface that comes from below.
    expect(shapes[4]!.surface.hy).toBeCloseTo(body.hy)
    expect(shapes[4]!.body.cy).toBeLessThan(body.cy - 2)
    expect(shapes[4]!.card).toBe(0)
    // On its way it is carried past its place, by less than the 60 px of a drop.
    const low = Math.max(...shapes.map((s) => s.surface.cy))
    expect(low).toBeGreaterThan(204 + 15)
    expect(low).toBeLessThan(204 + 60)
    const last = shapes.at(-1)!
    expect(last.surface.cy).toBeCloseTo(204, 0)
    expect(last.surface.hx).toBeCloseTo(128, 0)
    expect(last.surface.hy).toBeCloseTo(94, 0)
    expect(last.surface.r).toBeCloseTo(26, 0)
    expect(last.card).toBe(1)
  })

  it('from the top it is thrown down and carried above its place', () => {
    const shapes = play(new Morph(), true, 'default', 1)
    expect(shapes[4]!.body.cy).toBeGreaterThan(body.cy + 2)
    expect(Math.min(...shapes.map((s) => s.surface.cy))).toBeLessThan(204 - 15)
  })

  it('closes calmly: straight back, never past the button, its content gone first', () => {
    const morph = new Morph()
    play(morph, true)
    for (let i = 0; i < 9; i++) morph.step(FRAME, false, 'default')
    expect(morph.content).toBe(0)
    expect(morph.at).toBeGreaterThan(0.2)
    const heights = play(morph, false).map((s) => s.surface.hy)
    expect(heights).toEqual(heights.toSorted((a, b) => b - a))
    expect(heights.at(-1)).toBeGreaterThanOrEqual(body.hy)
    expect(morph.at).toBe(0)
  })

  it('opened again on its way back it goes on from there, with no wait and no throw', () => {
    const morph = new Morph()
    play(morph, true)
    for (let i = 0; i < 8; i++) morph.step(FRAME, false, 'default')
    const at = morph.at
    morph.step(FRAME, true, 'default')
    morph.step(FRAME, true, 'default')
    expect(morph.at).toBeGreaterThan(at - 0.02)
    expect(morph.shape(body, button, surface, 26, -1).body.cy).toBeCloseTo(body.cy)
  })

  it("at tempo 'quick' it takes less than half as long", () => {
    const usual = play(new Morph(), true).length
    expect(play(new Morph(), true, 'quick').length).toBeLessThan(usual / 2)
  })
})

describe('its content', () => {
  const list = { left: 16, top: 16, width: 224, height: 156 }

  it('at rest is where it is', () => {
    const at = ride({ cx: 308, cy: 204, hx: 128, hy: 94, r: 26 }, surface, list)
    expect(at.zoom).toEqual([1, 1])
    expect(at.moved[0]).toBeCloseTo(0)
    expect(at.moved[1]).toBeCloseTo(0)
  })

  it('shrinks with a small round surface until its corners are inside', () => {
    const round = { cx: 308, cy: 204, hx: 60, hy: 50, r: 50 }
    const { zoom } = ride(round, surface, list)
    const [x, y] = [(list.width / 2) * zoom[0], (list.height / 2) * zoom[1]]
    expect(Math.hypot(Math.max(0, x - 10), y)).toBeLessThan(51)
    expect(zoom[0] / zoom[1]).toBeLessThan(1.13)
  })
})
