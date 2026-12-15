import { describe, expect, it } from 'vite-plus/test'

import { displacementAt, displacementPixels, insideDistance } from './displacement.ts'

const card = { width: 200, height: 100, radius: 20 }

describe('insideDistance', () => {
  it('is positive inside, zero on the edge and negative outside', () => {
    expect(insideDistance(100, 50, card)).toBeCloseTo(50)
    expect(insideDistance(0, 50, card)).toBeCloseTo(0)
    expect(insideDistance(-10, 50, card)).toBeCloseTo(-10)
  })

  it('follows the rounded corner', () => {
    // The corner's centre is (20, 20); a point 20 px from it along the diagonal is on the edge.
    const edge = 20 - 20 / Math.SQRT2
    expect(insideDistance(edge, edge, card)).toBeCloseTo(0, 5)
  })
})

describe('displacementAt', () => {
  it('reads straight through away from the rim', () => {
    expect(displacementAt(100, 50, card, 16)).toEqual([0, 0])
  })

  it('reads from further inside near each edge', () => {
    const [leftX] = displacementAt(1, 50, card, 16)
    const [rightX] = displacementAt(199, 50, card, 16)
    const [, topY] = displacementAt(100, 1, card, 16)
    expect(leftX).toBeGreaterThan(0.8)
    expect(rightX).toBeLessThan(-0.8)
    expect(topY).toBeGreaterThan(0.8)
  })

  it('falls off towards the inner end of the bevel', () => {
    const [near] = displacementAt(2, 50, card, 16)
    const [far] = displacementAt(12, 50, card, 16)
    expect(near).toBeGreaterThan(far)
    expect(far).toBeGreaterThan(0)
  })

  it('does nothing outside the glass or with no bevel', () => {
    expect(displacementAt(-5, 50, card, 16)).toEqual([0, 0])
    expect(displacementAt(1, 50, card, 0)).toEqual([0, 0])
  })
})

describe('displacementPixels', () => {
  it('encodes no displacement as 128 and fills every pixel', () => {
    const pixels = displacementPixels(card, 16)
    expect(pixels.length).toBe(200 * 100 * 4)
    const centre = (50 * 200 + 100) * 4
    expect(Array.from(pixels.slice(centre, centre + 4))).toEqual([128, 128, 128, 255])
    const left = (50 * 200 + 0) * 4
    expect(pixels[left]).toBeGreaterThan(200)
  })
})
