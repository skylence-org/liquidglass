import { describe, expect, it } from 'vite-plus/test'

import { cornersOf, displacementAt, displacementPixels, insideDistance, parseRadius } from './displacement.ts'

const card = { width: 200, height: 100, radius: 20 }

const style = (tl: string, tr = tl, br = tl, bl = tl): Parameters<typeof cornersOf>[0] => ({
  borderTopLeftRadius: tl,
  borderTopRightRadius: tr,
  borderBottomRightRadius: br,
  borderBottomLeftRadius: bl,
})

describe('cornersOf', () => {
  it('gives the top left radius, and the four where they differ', () => {
    expect(cornersOf(style('18px', '18px', '0px', '0px'), 448, 46)).toEqual({ radius: 18, corners: [18, 18, 0, 0] })
    expect(cornersOf(style('0px', '0px', '18px', '18px'), 448, 46)).toEqual({ radius: 0, corners: [0, 0, 18, 18] })
  })

  it('leaves the corners out where all four are alike, and reads a percentage of the shorter side', () => {
    expect(cornersOf(style('18px'), 448, 46)).toEqual({ radius: 18, corners: undefined })
    expect(cornersOf(style('50%'), 100, 40)).toEqual({ radius: 20, corners: undefined })
  })
})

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

describe('a shape round on one side only', () => {
  // The last tile of a block: square above, round below.
  const tile = { width: 200, height: 100, radius: 0, corners: [0, 0, 20, 20] as const }

  it('has each corner as round as it is', () => {
    const edge = 20 - 20 / Math.SQRT2
    expect(insideDistance(edge, edge, tile)).toBeCloseTo(edge, 5)
    expect(insideDistance(edge, 100 - edge, tile)).toBeCloseTo(0, 5)
    expect(insideDistance(200 - edge, 100 - edge, tile)).toBeCloseTo(0, 5)
  })

  it('bends the page round the corners that are round', () => {
    expect(displacementAt(1, 99, tile, 16)).toEqual([0, 0])
    expect(displacementAt(1, 1, tile, 16)).not.toEqual([0, 0])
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

describe('parseRadius', () => {
  it('reads pixels, including the exponent form of a huge radius', () => {
    expect(parseRadius('20px', 200, 40)).toBe(20)
    expect(parseRadius('3.35544e+07px', 200, 40)).toBeGreaterThan(1000)
  })

  it('takes a percentage of the shorter side', () => {
    expect(parseRadius('50%', 200, 40)).toBe(20)
  })

  it('treats anything else as square', () => {
    expect(parseRadius('', 200, 40)).toBe(0)
    expect(parseRadius('bad', 200, 40)).toBe(0)
  })
})

describe('the defaults bend the rim without mirroring it', () => {
  it('reads further in the further in you look (24 px over a 48 px bevel)', () => {
    const shape = { width: 200, height: 120, radius: 20 }
    let previous = -Infinity
    for (let x = 0.5; x < 60; x += 0.5) {
      const [dx] = displacementAt(x, 50, shape, 48)
      const reads = x + 24 * dx
      expect(reads).toBeGreaterThanOrEqual(previous)
      previous = reads
    }
  })
})
