import { describe, expect, it } from 'vite-plus/test'

import { springCurve } from './input-error.ts'

// Their pill comes in on motion's spring with bounce 0.2 and visualDuration 0.2 s (INPUT_ERROR).
describe('springCurve', () => {
  const curve = springCurve(0.2, 0.2)
  const points = curve.easing.replace('linear(', '').replace(')', '').split(', ').map(Number)

  it('settles in the time their formula gives (stiffness (2π / 1.2 vd)², damping 2 (1 − bounce) √stiffness)', () => {
    // 354 ms: their springCurve (glass-input.tsx at ce60ac1) evaluated for these two numbers.
    expect(curve.ms).toBe(354)
  })

  it('goes from 0 to 1 in 49 points, and overshoots on the way, as a bounce does', () => {
    expect(points).toHaveLength(49)
    expect(points[0]).toBe(0)
    expect(points.at(-1)).toBe(1)
    expect(Math.max(...points)).toBeGreaterThan(1)
  })
})
