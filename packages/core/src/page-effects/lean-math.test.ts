import { describe, expect, it } from 'vite-plus/test'

import { fieldAt, GATHER, gathering, partWithin, shownWithin } from './lean-math.ts'

const reach = GATHER.span * GATHER.reach

describe('gathering', () => {
  it('leans in from flat over GATHER.in, as ease(p) × p, with no crest', () => {
    const drive = gathering()
    expect(drive(0, 0, reach)).toEqual({ gather: 0, haze: 0, front: 0, ring: 0 })
    const half = drive(GATHER.in / 2, 0, reach)
    // ease(0.5) × 0.5 = 0.25
    expect(half?.gather).toBeCloseTo(0.25, 10)
    expect(half?.ring).toBe(0)
    expect(drive(GATHER.in - 1e-6, 0, reach)?.gather).toBeCloseTo(1, 5)
  })

  it('takes over from where the lean before had the page', () => {
    const drive = gathering()
    expect(drive(0, 0.6, reach)?.gather).toBeCloseTo(0.6, 10)
    // Half way in: 0.6 + 0.4 × 0.25
    expect(drive(GATHER.in / 2, 0.6, reach)?.gather).toBeCloseTo(0.7, 10)
  })

  it('lets go as (1 − t / release)² while the crest runs out from peek × reach and fades', () => {
    const drive = gathering()
    drive(GATHER.in - 1e-9, 0, reach)
    // Let go at 1: all the way in.
    const start = drive(GATHER.in, 0, reach)
    expect(start?.gather).toBeCloseTo(1, 6)
    expect(start?.front).toBeCloseTo(GATHER.peek * reach, 6)
    expect(start?.ring).toBe(0)
    const mid = drive(GATHER.in + GATHER.release / 2, 0, reach)
    expect(mid?.gather).toBeCloseTo(0.25, 6)
    expect(mid?.haze).toBe(mid?.gather)
    // Past the ramp the crest is at full strength, less how far it has run: (1 − k)^1.2.
    const since = 300
    const k = since / GATHER.run
    const late = drive(GATHER.in + since, 0, reach)
    expect(late?.gather).toBe(0)
    expect(late?.ring).toBeCloseTo((1 - k) ** 1.2, 6)
    expect(late?.front).toBeCloseTo((GATHER.peek + (1 - GATHER.peek) * (1 - (1 - k) ** 2.4)) * reach, 6)
  })

  it('ends once the crest has run its course', () => {
    const drive = gathering()
    expect(drive(GATHER.in + GATHER.run - 1, 0, reach)).not.toBeNull()
    expect(drive(GATHER.in + GATHER.run, 0, reach)).toBeNull()
  })
})

describe('shownWithin', () => {
  const l = GATHER.falloff * GATHER.span
  const most = (a: number, b: number, dist: number): number =>
    dist * a * Math.exp(-dist / l) + b * Math.exp((-2 * dist) / l)

  it('is 0 for a lean too slight to move the page a fifth of a pixel', () => {
    expect(shownWithin(0, 0, l, reach)).toBe(0)
    expect(shownWithin(0.001, 0.01, l, reach)).toBe(0)
  })

  it('is the whole field for a lean that moves its edge', () => {
    expect(shownWithin(2 * GATHER.pull, GATHER.haze, l, reach)).toBe(reach)
  })

  it('ends where the lean moves the page by a fifth of a pixel', () => {
    // The lean that just moves the edge of the field (reach) is 0.03; one that moves nothing, 0.017.
    for (const gather of [0.02, 0.025, 0.03]) {
      const far = shownWithin(gather * GATHER.pull, 0, l, reach)
      expect(far).toBeGreaterThan(l)
      expect(far).toBeLessThan(reach)
      expect(most(gather * GATHER.pull, 0, far)).toBeCloseTo(0.19, 4)
    }
  })

  it('grows as the page leans further in', () => {
    const a = shownWithin(0.02 * GATHER.pull, 0, l, reach)
    const b = shownWithin(0.025 * GATHER.pull, 0, l, reach)
    expect(b).toBeGreaterThan(a)
  })
})

describe('fieldAt', () => {
  const view = { width: 800, height: 600 }

  it('reaches span × 1.15 around the point, within the viewport', () => {
    expect(fieldAt({ x: 400, y: 300 }, view)).toEqual({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      span: 420,
      reach,
    })
    expect(fieldAt({ x: 400, y: 300 }, view, 200)).toEqual({
      left: 170,
      top: 70,
      right: 630,
      bottom: 530,
      span: 200,
      reach: 200 * GATHER.reach,
    })
  })

  it('measures a span of 120 at least, and stays below `above`', () => {
    expect(fieldAt({ x: 400, y: 300 }, view, 10)?.span).toBe(120)
    expect(fieldAt({ x: 400, y: 300 }, view, 200, 100.5)?.top).toBe(101)
  })

  it('is null where too little of it is in the viewport', () => {
    expect(fieldAt({ x: -300, y: 300 }, view, 200)).toBeNull()
    expect(fieldAt({ x: 400, y: 300 }, view, 200, 595)).toBeNull()
  })
})

describe('partWithin', () => {
  it('is the box within far of the point, a px to spare, in device px, clamped to the canvas', () => {
    expect(partWithin({ x: 100, y: 80 }, 20, 2, 400, 400)).toEqual({ x0: 158, x1: 242, y0: 118, y1: 202 })
    expect(partWithin({ x: 10, y: 10 }, 50, 1, 100, 40)).toEqual({ x0: 0, x1: 61, y0: 0, y1: 40 })
  })
})
