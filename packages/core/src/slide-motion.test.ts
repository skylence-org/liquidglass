import { describe, expect, it } from 'vite-plus/test'

import { geometryOf, HOLD_SECONDS, newSlide, stepSlide, type Drive, type Slide } from './slide-motion.ts'
import { frameOf } from './slide-shape.ts'

/** A 320 x 48 track, a 40 px thumb: 272 px of travel. */
const geo = geometryOf(320, 48, 40, 8, 8)
const drive = (over: Partial<Drive> = {}): Drive => ({
  input: 'none',
  dragGoal: 0,
  keyValue: 0,
  state: 'idle',
  lensOn: false,
  custom: false,
  fill: true,
  ...over,
})
const DT = 1 / 60

/** Steps `seconds` of frames; the result of the last. */
function run(s: Slide, d: Drive, seconds: number, still = false): ReturnType<typeof stepSlide> {
  let last = stepSlide(s, geo, d, DT, still)
  for (let t = DT; t < seconds; t += DT) last = stepSlide(s, geo, d, DT, still)
  return last
}

describe('slide motion', () => {
  it('the thumb is clear glass at rest, and white once it is locked at the end', () => {
    for (const still of [false, true]) {
      const s = newSlide('idle')
      run(s, drive(), 0.5, still)
      expect(s.white.x).toBe(0)
      s.locked = true
      run(s, drive({ state: 'pending' }), 1, still)
      expect(s.white.x).toBe(1)
      s.locked = false
      run(s, drive(), 1, still)
      expect(s.white.x).toBe(0)
    }
    expect(newSlide('success').white.x).toBe(1)
  })

  it('a held key glides to the end in HOLD_SECONDS, with motion and with reduced motion alike', () => {
    for (const still of [false, true]) {
      const s = newSlide('idle')
      const d = drive({ input: 'hold' })
      run(s, d, HOLD_SECONDS * 0.5, still)
      expect(s.hold).toBeGreaterThan(0.4)
      expect(s.hold).toBeLessThan(0.6)
      expect(run(s, d, HOLD_SECONDS * 0.2, still).held).toBe(false)
      expect(run(s, d, HOLD_SECONDS * 0.4, still).held).toBe(true)
    }
  })

  it('reduced motion: one frame of a held key moves the thumb by one frame of the glide, not to the end', () => {
    const s = newSlide('idle')
    stepSlide(s, geo, drive({ input: 'hold' }), DT, true)
    expect(s.x.x).toBeCloseTo((DT / HOLD_SECONDS) * geo.travel, 5)
    expect(s.locked).toBe(false)
  })

  it('a thumb that is let go at the end arrives once, and the track draws in', () => {
    const s = newSlide('idle')
    s.locked = true
    const steps = Array.from({ length: 90 }, () => stepSlide(s, geo, drive({ state: 'pending' }), DT, false))
    expect(steps.filter((step) => step.arrived)).toHaveLength(1)
    expect(s.collapse.x).toBeGreaterThan(0.99)
    expect(s.x.x).toBeCloseTo(geo.travel, 0)
  })

  it('a thumb dragged short springs back to the start', () => {
    const s = newSlide('idle')
    run(s, drive({ input: 'drag', dragGoal: 100 }), 0.5)
    expect(s.x.x).toBeGreaterThan(80)
    run(s, drive(), 2)
    expect(s.x.x).toBeCloseTo(0, 1)
  })

  it('a finger past the start moves the thumb ever less, never past the wall', () => {
    const s = newSlide('idle')
    run(s, drive({ input: 'drag', dragGoal: -500 }), 1)
    expect(s.x.x).toBeLessThan(0)
    expect(s.x.x).toBeGreaterThan(-geo.pad)
  })

  it('opening again after a success: the thumb waits at the end until the track is open, then flies home', () => {
    const s = newSlide('success')
    s.x.x = s.tail.x = geo.travel
    s.reopening = true
    s.arrived = false
    const steps = Array.from({ length: 120 }, () => ({
      freed: stepSlide(s, geo, drive({ state: 'idle' }), DT, false).freed,
      x: s.x.x,
    }))
    const at = steps.findIndex((step) => step.freed)
    expect(steps.filter((step) => step.freed)).toHaveLength(1)
    expect(at).toBeGreaterThan(5)
    expect(steps.slice(0, at).every((step) => step.x > geo.travel - 1)).toBe(true)
    expect(steps.at(-1)?.x).toBeCloseTo(0, 0)
  })

  it('the success kicks the pop once', () => {
    const s = newSlide('idle')
    s.locked = s.arrived = true
    s.x.x = s.tail.x = geo.travel
    s.collapse.x = 1
    const steps = Array.from({ length: 60 }, () => stepSlide(s, geo, drive({ state: 'success' }), DT, false))
    expect(steps.filter((step) => step.kicked)).toHaveLength(1)
    expect(s.morph.x).toBeGreaterThan(0.9)
    expect(s.dissolve.x).toBeGreaterThan(0.9)
  })
})

describe('slide shape', () => {
  it('at rest the track and the fill keep their own shapes and the fill is hidden', () => {
    const f = frameOf(newSlide('idle'), geo, 'none', false, true)
    expect(f.fillPath).toBeNull()
    expect(f.bedPath).toBeNull()
    expect(f.veil).toBe(0)
    expect(f.fade).toBe(1)
    expect(f.shown).toBe(0)
  })

  it('a dragged thumb pulls the fill out, bridged to its tail, and swells the track', () => {
    const s = newSlide('idle')
    run(s, drive({ input: 'drag', dragGoal: 150 }), 0.12)
    const f = frameOf(s, geo, 'drag', false, true)
    expect(f.fillWidth).toBeGreaterThan(geo.d + 20)
    expect(f.fillPath).toMatch(/^path\('M20 /u)
    expect(f.bedPath).toMatch(/^path\('M24 /u)
    expect(f.veil).toBe(1)
  })

  it('a bare track never shows the fill', () => {
    const s = newSlide('idle')
    run(s, drive({ input: 'drag', dragGoal: 150 }), 0.5)
    expect(frameOf(s, geo, 'drag', false, false).veil).toBe(0)
  })

  it('landing against the start squashes the thumb; a finger only leans it in', () => {
    const s = newSlide('idle')
    s.x.x = -12
    const landed = frameOf(s, geo, 'none', false, true)
    const held = frameOf(s, geo, 'drag', false, true)
    expect(landed.stretch[0]).toBeLessThan(1)
    expect(landed.stretch[1]).toBeGreaterThan(1)
    expect(held.stretch[0]).toBeCloseTo(1, 5)
  })
})
