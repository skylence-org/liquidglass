import { describe, expect, it } from 'vite-plus/test'

import recorded from './slider.json' with { type: 'json' }
import { DEFAULTS, frameOf, lensOf, sliderState, stepSlider } from './slider-lens.ts'
import { deviceSize, lensBlock, TOKENS, writeLens, type LensBlock } from './switch-look.ts'

// The Lens block Liquid Glass UI's RangeSlider gives its shader (their harness's /slider.html, md,
// a 320 px track at 50 of 0 to 100, read back from its uniform buffer with
// tools/reference/slider.mjs): at rest (`rest`) and held down on the thumb until it rests (the
// last frame of `press`), light and dark, at 1 and 2 device px per CSS px. The cursor light and
// the light under a press are the page's, not the lens's: they are left out (slider.spec.ts
// compares them, frame by frame).
const PAGE = new Set(['uLightDir', 'uLightMix', 'uLight'])
const LENGTH = 320

/** A value as a float32 block keeps it (and JSON: -0 is 0 there). */
const f32 = (v: number | number[]): number | number[] =>
  Array.isArray(v) ? v.map((x) => Math.fround(x) + 0) : Math.fround(v) + 0

/** A recorded block without what the page gives it. */
const lensPart = (block: Record<string, number | number[]>): Record<string, number | number[]> =>
  Object.fromEntries(Object.entries(block).filter(([k]) => !PAGE.has(k)))

const cases = Object.entries(recorded).map(([name, block]) => {
  const [state = '', scheme = 'light', dpr = '1'] = name.split(' ')
  return {
    name,
    pressed: state === 'pressed',
    scheme: scheme === 'dark' ? ('dark' as const) : ('light' as const),
    dpr: Number(dpr),
    block,
  }
})

/** Ours for a case, as a float32 block keeps it. */
function ours(pressed: boolean, scheme: 'light' | 'dark', dpr: number): Record<string, number | number[]> {
  const frame = frameOf('md', LENGTH)
  const units = LENGTH / frame.unit
  const s = sliderState(0.5)
  if (pressed) {
    // Held down: the press springs on 16 ms frames (the first after a rest steps 1/60 s), and the
    // last frame drawn is the last on which it still moved.
    s.pressed = true
    let last = { ...s, value: { ...s.value }, press: { ...s.press } }
    for (let dt = 1 / 60, t = 0; t < 1.2; t += dt, dt = 0.016) {
      if (!stepSlider(s, 0.5, units, dt, false)) break
      last = { ...s, value: { ...s.value }, press: { ...s.press } }
    }
    Object.assign(s, last)
  }
  const [width, height] = deviceSize(frame, dpr)
  const u: LensBlock = lensBlock()
  writeLens(u, lensOf(s, units, DEFAULTS), { width, height, unit: frame.unit, dpr }, '', TOKENS[scheme])
  return Object.fromEntries(
    Object.entries(u)
      .filter(([k]) => !PAGE.has(k))
      .map(([k, v]) => [k, f32(v)]),
  )
}

describe('the slider lens, against the block Liquid Glass UI gives its shader', () => {
  it.each(cases)('$name', ({ pressed, scheme, dpr, block }) => {
    expect(ours(pressed, scheme, dpr)).toEqual(lensPart(block))
  })
})

describe('the thumb', () => {
  it('stretches while it moves fast and comes back to round at rest', () => {
    const s = sliderState(0)
    let widest = 1
    for (let i = 0; i < 120; i++) {
      stepSlider(s, 1, 800, 1 / 60, false)
      widest = Math.max(widest, lensOf(s, 800, DEFAULTS).stretchX)
    }
    expect(widest).toBeGreaterThan(1.03)
    expect(widest).toBeLessThanOrEqual(1.04)
    expect(lensOf(s, 800, DEFAULTS).stretchX).toBe(1)
  })

  it('stays inside the track at either end', () => {
    for (const fraction of [0, 1]) {
      const lens = lensOf(sliderState(fraction), 400, DEFAULTS)
      expect(lens.x - lens.hx).toBeGreaterThanOrEqual(80)
      expect(lens.x + lens.hx).toBeLessThanOrEqual(480)
    }
  })

  it('under reduced motion is where the value is at once', () => {
    const s = sliderState(0)
    s.pressed = true
    expect(stepSlider(s, 0.7, 800, 1 / 60, true)).toBe(false)
    expect([s.value.x, s.press.x, s.stretch]).toEqual([0.7, 1, 0])
  })
})
