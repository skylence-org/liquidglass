import { describe, expect, it } from 'vite-plus/test'

import {
  EASE,
  MORPH,
  SPRING,
  SPRING_QUICK,
  bezier,
  head,
  restOf,
  spring,
  step,
  tween,
  walk,
} from './accordion-motion.ts'

/** Runs a spring at 16 ms frames and returns its x at each frame. */
function run(stiffness: number, damping: number, from: number, to: number, ms: number): number[] {
  const s = spring(from)
  s.to = to
  const xs: number[] = []
  for (let t = 0; t < ms; t += 16) {
    step(s, stiffness, damping, 0.016)
    xs.push(s.x)
  }
  return xs
}

describe('bezier', () => {
  it('is linear for a straight line and pinned at both ends', () => {
    const line = bezier(0.25, 0.25, 0.75, 0.75)
    expect(line(0)).toBe(0)
    expect(line(1)).toBe(1)
    expect(line(0.4)).toBeCloseTo(0.4, 4)
  })

  it("passes through the point of their pill's ease at t = 0.5, worked out by hand", () => {
    // cubic-bezier(0.645, 0.045, 0.355, 1) at curve parameter 0.5: x = 0.5 exactly, y = 3(0.045)(0.5)(0.25) + 3(1)(0.25)(0.5) + 0.125 = 0.516875.
    expect(EASE(0.5)).toBeCloseTo(0.516875, 5)
    expect(EASE(0.1)).toBeLessThan(0.02)
    expect(EASE(0.9)).toBeGreaterThan(0.98)
  })
})

describe('the pill tween', () => {
  it('goes from one size to the other in 450 ms and rests there', () => {
    const side = tween()
    head(side, 56, 300, MORPH)
    // 28 frames of 16 ms are 448 ms: still on its way; the 29th, at 464 ms, is past its 450.
    for (let i = 0; i < 28; i++) walk(side, 0.016)
    expect(side.x).toBeLessThan(300)
    expect(walk(side, 0.016)).toBe(false)
    expect(side.x).toBe(300)
  })

  it('turned back half way, takes as much less time as it had come short', () => {
    const side = tween()
    head(side, 56, 300, MORPH)
    for (let i = 0; i < 10; i++) walk(side, 0.016)
    const where = side.x
    head(side, where, 56, MORPH)
    expect(side.d).toBeLessThan(MORPH.closeSeconds)
    expect(side.d).toBeGreaterThan(0)
    expect(side.from).toBe(where)
  })

  it('a second head to a new size starts from the start of its whole time', () => {
    const side = tween()
    head(side, 0, 100, MORPH)
    walk(side, 0.1)
    head(side, side.x, 200, MORPH)
    expect(side.k).toBe(1)
    expect(side.d).toBe(MORPH.seconds)
  })
})

describe('the tiles spring (from their 16 ms recording of the Skiper UI accordion)', () => {
  it('goes 11% past its size about 240 ms in and has settled by 650 ms', () => {
    const xs = run(SPRING.stiffness, SPRING.bounce, 0, 100, 1000)
    const peak = Math.max(...xs)
    expect(peak).toBeGreaterThan(108)
    expect(peak).toBeLessThan(114)
    expect(xs.indexOf(peak) * 16).toBeGreaterThanOrEqual(200)
    expect(xs.indexOf(peak) * 16).toBeLessThanOrEqual(260)
    // Within 2% of its size from 650 ms on.
    for (const x of xs.slice(Math.ceil(650 / 16))) expect(Math.abs(x - 100)).toBeLessThan(2)
  })

  it('does not go past its size without the bounce', () => {
    const xs = run(SPRING.stiffness, SPRING.flat, 0, 100, 1500)
    expect(Math.max(...xs)).toBeLessThanOrEqual(100.5)
    expect(xs.at(-1)).toBe(100)
  })

  it('the quick tempo goes about 3% past and is within 2% by 250 ms', () => {
    const xs = run(SPRING_QUICK.stiffness, SPRING_QUICK.bounce, 0, 100, 600)
    const peak = Math.max(...xs)
    expect(peak).toBeGreaterThan(101.5)
    expect(peak).toBeLessThan(105)
    for (const x of xs.slice(Math.ceil(250 / 16))) expect(Math.abs(x - 100)).toBeLessThan(2.5)
  })

  it('a frame of any length lands where a quarter-millisecond slicing does', () => {
    const a = spring(0)
    a.to = 100
    const b = spring(0)
    b.to = 100
    for (let i = 0; i < 30; i++) {
      step(a, SPRING.stiffness, SPRING.bounce, 0.016)
      for (let j = 0; j < 64; j++) step(b, SPRING.stiffness, SPRING.bounce, 0.00025)
    }
    expect(a.x).toBeCloseTo(b.x, 1)
  })

  it('reports rest once it has come to its size', () => {
    const s = spring(5)
    expect(step(s, 300, 20, 0.016)).toBe(false)
    s.to = 6
    for (let i = 0; i < 200; i++) step(s, 300, 35, 0.016)
    expect(step(s, 300, 35, 0.016)).toBe(false)
    expect(s.x).toBe(6)
    expect(s.v).toBe(0)
  })
})

describe('where a tile rests', () => {
  it('rounds the outer ends of the block and nothing between closed tiles, which overlap by 1 px', () => {
    const open = [false, false, false]
    expect(restOf(open, 0)).toEqual({ marginTop: 0, marginBottom: 0, top: 18, bottom: 0 })
    expect(restOf(open, 1)).toEqual({ marginTop: -1, marginBottom: 0, top: 0, bottom: 0 })
    expect(restOf(open, 2)).toEqual({ marginTop: -1, marginBottom: 0, top: 0, bottom: 18 })
  })

  it('opens the middle one with 10 px around it, round all round, and rounds the faces of its neighbours', () => {
    const open = [false, true, false]
    expect(restOf(open, 1)).toEqual({ marginTop: 10, marginBottom: 10, top: 18, bottom: 18 })
    expect(restOf(open, 0)).toEqual({ marginTop: 0, marginBottom: 0, top: 18, bottom: 18 })
    expect(restOf(open, 2)).toEqual({ marginTop: 0, marginBottom: 0, top: 18, bottom: 18 })
  })
})
