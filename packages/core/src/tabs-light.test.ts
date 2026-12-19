import { describe, expect, it } from 'vite-plus/test'

import { Landing } from './tabs-light.ts'

const amountOf = (landing: Landing): number => landing.glow()?.[3] ?? 0
const reachOf = (landing: Landing): number => landing.glow()?.[2] ?? 0

/** Steps the light a second at 60 frames, and gives its brightest amount. */
function peak(landing: Landing): number {
  let most = 0
  for (let i = 0; i < 60; i++) {
    landing.step(1 / 60, false)
    most = Math.max(most, amountOf(landing))
  }
  return most
}

describe('the light of a lens that lands', () => {
  it('is out until a lens lands', () => {
    expect(new Landing().glow()).toBeUndefined()
  })

  it('peaks at a choice of a press and its size, then goes out', () => {
    const landing = new Landing()
    landing.land(40)
    const most = peak(landing)
    expect(most).toBeGreaterThan(1)
    expect(most).toBeLessThanOrEqual(0.45 * 3.55 + 1e-9)
    expect(landing.lit).toBe(false)
    expect(landing.glow()).toBeUndefined()
  })

  it('reaches 1.6 times the list at first, and spreads as it fades', () => {
    const landing = new Landing()
    landing.land(40)
    landing.step(1 / 60, false)
    const first = reachOf(landing)
    expect(first).toBeGreaterThanOrEqual(40 * 1.6)
    for (let i = 0; i < 6; i++) landing.step(1 / 60, false)
    expect(reachOf(landing)).toBeGreaterThan(first)
  })

  it('is not there under reduced motion', () => {
    const landing = new Landing()
    landing.land(40)
    landing.step(1 / 60, true)
    expect(landing.glow()).toBeUndefined()
  })
})
