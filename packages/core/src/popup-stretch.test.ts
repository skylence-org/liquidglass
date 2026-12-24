import { describe, expect, it } from 'vite-plus/test'

import { optionsIn, Stretch, type Stretched } from './popup-stretch.ts'

const button = { left: 100, top: 40, width: 132, height: 48 }
const body = { cx: 166, cy: 64, hx: 66, hy: 24 }
const list = { left: 78, top: 100, width: 176, height: 172 }
const ALL = optionsIn(4)
const FRAME = 0.016

/** Runs it to its end, at most four seconds, and gives each frame's shape. */
function play(stretch: Stretch, open: boolean, tempo: 'default' | 'quick' = 'default'): Stretched[] {
  const shapes: Stretched[] = []
  for (let i = 0; i < 250; i++) {
    const moving = stretch.step(FRAME, open, tempo, ALL)
    shapes.push(stretch.shape(body, button, list, 24))
    if (!moving) break
  }
  return shapes
}

describe('a list that swells out of its button', () => {
  it('starts inside the button, holds on by a neck, lets go once, and lands on its box', () => {
    const stretch = new Stretch()
    const shapes = play(stretch, true)
    const first = shapes[0]!.list
    expect(first.cy + first.hy).toBeLessThan(button.top + button.height + 6)
    const held = shapes.map((s) => s.joined)
    expect(held.slice(0, 4)).toContain(true)
    expect(held.lastIndexOf(true)).toBeLessThan(shapes.length / 2)
    expect(held.slice(held.lastIndexOf(true) + 1).some(Boolean)).toBe(false)
    const last = shapes.at(-1)!
    expect(last.list.cx).toBeCloseTo(166, 0)
    expect(last.list.cy).toBeCloseTo(186, 0)
    expect(last.list.hx).toBeCloseTo(88, 0)
    expect(last.list.hy).toBeCloseTo(86, 0)
    expect(last.card).toBe(1)
    expect(stretch.shown).toBeCloseTo(ALL)
  })

  it('closes by the same shapes, faster, in the other order', () => {
    const stretch = new Stretch()
    const there = play(stretch, true)
    const back = play(stretch, false)
    expect(back.length).toBeLessThan(there.length / 2)
    // Each shape on the way back is one of the way there, or between two.
    const heights = there.map((s) => s.list.hy)
    const most = Math.max(...heights)
    for (const { list: shape } of back.slice(0, -1)) {
      expect(shape.hy).toBeLessThanOrEqual(most + 0.01)
      const near = Math.min(...heights.map((h) => Math.abs(h - shape.hy)))
      expect(near).toBeLessThan(7)
    }
    expect(stretch.at).toBe(0)
    expect(stretch.shown).toBe(0)
  })

  it('turned round half way it goes on from that frame, both times', () => {
    const stretch = new Stretch()
    for (let i = 0; i < 14; i++) stretch.step(FRAME, true, 'default', ALL)
    const at = stretch.at
    expect(at).toBeGreaterThan(0.3)
    stretch.step(FRAME, false, 'default', ALL)
    expect(stretch.at).toBeLessThan(at)
    expect(at - stretch.at).toBeLessThan(0.25)
    for (let i = 0; i < 2; i++) stretch.step(FRAME, false, 'default', ALL)
    const low = stretch.at
    stretch.step(FRAME, true, 'default', ALL)
    expect(stretch.at).toBeGreaterThanOrEqual(low - 0.01)
    play(stretch, true)
    expect(stretch.at).toBeCloseTo(1, 1)
  })

  it('shut after it opened at once, it goes back on springs of its own', () => {
    const stretch = new Stretch()
    stretch.jump(true, ALL)
    const back = play(stretch, false)
    expect(back.length).toBeGreaterThan(5)
    expect(back.length).toBeLessThan(60)
    expect(stretch.at).toBe(0)
  })

  it("at tempo 'quick' it takes about half as long", () => {
    const usual = play(new Stretch(), true).length
    expect(play(new Stretch(), true, 'quick').length).toBeLessThan(usual * 0.6)
  })

  it('opened upwards the list lies above, and the button leans that way', () => {
    const above = { ...list, top: -140 }
    const stretch = new Stretch()
    for (let i = 0; i < 12; i++) stretch.step(FRAME, true, 'default', ALL)
    const shape = stretch.shape(body, button, above, 24)
    expect(shape.list.cy).toBeLessThan(button.top)
    expect(shape.body.cy).toBeLessThan(body.cy)
  })
})
