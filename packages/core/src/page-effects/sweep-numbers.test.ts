import { describe, expect, it } from 'vite-plus/test'

import { clamp } from './lean-math.ts'
import { ease, land, paletteOf, rgb, SWEEP } from './sweep-numbers.ts'

describe('rgb', () => {
  it('reads long and short hex as shares of 1', () => {
    expect(rgb('#ff8000')).toEqual([1, 128 / 255, 0])
    expect(rgb('#f80')).toEqual(rgb('#ff8800'))
  })
  it('reads what is not a colour as black', () => {
    expect(rgb('nope')).toEqual([0, 0, 0])
  })
})

describe('curves', () => {
  it('run from 0 to 1 and are monotonic', () => {
    for (const curve of [ease, land]) {
      expect(curve(0)).toBe(0)
      expect(curve(1)).toBe(1)
      let last = 0
      for (let t = 0.05; t <= 1; t += 0.05) {
        expect(curve(t)).toBeGreaterThanOrEqual(last)
        last = curve(t)
      }
    }
  })
  it('land is fastest at the start and ease is slowest there', () => {
    expect(land(0.1)).toBeGreaterThan(ease(0.1))
  })
})

describe('paletteOf', () => {
  it('reads four colours of your own as deep, vivid, light, pale (0-255 channels)', () => {
    const p = paletteOf(['#000000', '#ff0000', '#00ff00', '#0000ff'], SWEEP.palette)
    expect(p.behind).toEqual([0, 0, 0])
    expect(p.ahead).toEqual([0, 0, 255])
    expect(p.colors).toHaveLength(7)
    expect(p.colors[0]).toEqual([255, 0, 0])
    expect(p.colors[1]).toEqual([0, 255, 0])
  })
  it('repeats the colours it is given when there are fewer than four', () => {
    const p = paletteOf(['#ffffff'], SWEEP.palette)
    expect(p.ahead).toEqual([255, 255, 255])
    expect(p.behind).toEqual([255, 255, 255])
  })
  it('reads the cosine palette at seven places, in range, with a pale colour ahead of a dark one', () => {
    const p = paletteOf(null, SWEEP.palette)
    expect(p.colors).toHaveLength(7)
    for (const colour of [...p.colors, p.ahead, p.behind])
      for (const channel of colour) {
        expect(channel).toBeGreaterThanOrEqual(0)
        expect(channel).toBeLessThanOrEqual(255)
      }
    expect(p.ahead[0] + p.ahead[1] + p.ahead[2]).toBeGreaterThan(p.behind[0] + p.behind[1] + p.behind[2])
  })
  it('follows the palette it is given', () => {
    const grey = { a: [0.5, 0.5, 0.5], b: [0, 0, 0], c: [0.5, 0.5, 0.5], d: [0, 0, 0] } as const
    const p = paletteOf(null, grey)
    for (const colour of p.colors) expect(colour).toEqual([127.5, 127.5, 127.5])
  })
})

describe('SWEEP', () => {
  it('is the wave, from the top, with no colours of its own', () => {
    expect(SWEEP.look).toBe('wave')
    expect(SWEEP.from).toBe('top')
    expect(SWEEP.colors).toBeNull()
    expect(clamp(SWEEP.hold, 0, 2)).toBe(SWEEP.hold)
  })
})
