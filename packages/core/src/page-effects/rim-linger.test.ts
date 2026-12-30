import { describe, expect, it } from 'vite-plus/test'

import { lingering, TIMES } from './rim-linger.ts'
import { defaultStyle, duration, newFront, waveFront, type Rect, type WaveStyle } from './wave-model.ts'

// A window of 1728 × 1000, the one the original's landing was measured in, in the wave's points.
const K = 2.2
const [W, H] = [1728 / K, 1000 / K]
/** What was pressed, by its middle and its size in CSS px, as the wave has it. */
const at = (x: number, y: number, w = 130, h = 40): Rect => ({
  x: (x - w / 2) / K,
  y: (y - h / 2) / K,
  w: w / K,
  h: h / K,
})
/** A ring that leaves at once, as after a lean. */
const ring = (own: Partial<WaveStyle> = {}): WaveStyle => ({ ...defaultStyle('center'), anticipation: 0, ...own })
const timesOf = (style: WaveStyle): number[] => TIMES.map((name) => style[name])

/** How long after the ring has come to the last edge nine tenths of the nearest one's glow is gone, and of its line (s). */
function outlasts(style: WaveStyle, src: Rect): { rim: number; line: number } {
  const [x, y] = [src.x + src.w / 2, src.y + src.h / 2]
  const edges = [x, y, W - x, H - y]
  const [near, far] = [Math.min(...edges), Math.max(...edges)]
  const cleared = near + 0.6 * style.rimSoftness
  const total = duration(style)
  const front = newFront()
  let [reached, rim, line] = [0, 0, 0]
  for (let t = 0; t < total; t += 0.002) {
    waveFront(t / total, src, W, H, style, null, front)
    if (front.radius < far) reached = t
    if (front.clearRadius < cleared) rim = t
    if (front.hairClearRadius < cleared) line = t
  }
  return { rim: rim - reached, line: line - reached }
}

describe('lingering', () => {
  /** The end of the original's slide on its landing, and a button in the middle of the screen. */
  const kept = { landing: at(1026, 620, 58, 58), middle: at(864, 500) }
  for (const [name, src] of Object.entries(kept))
    it(`leaves the original's own times to a ring from the ${name}`, () => {
      const [now, own] = [lingering(ring(), src, W, H), ring()]
      for (const time of TIMES) expect(now[time]).toBeCloseTo(own[time], 1)
    })

  const near = {
    left: at(150, 500),
    right: at(1578, 500),
    top: at(864, 40),
    bottom: at(864, 960),
    corner: at(100, 60),
  }
  for (const [name, src] of Object.entries(near))
    it(`keeps the glow of the nearest edge until the ring is at the last one, as on the landing: ${name}`, () => {
      const landing = outlasts(ring(), kept.landing)
      expect(outlasts(ring(), src).rim).toBeLessThan(landing.rim - 0.1)
      const now = outlasts(lingering(ring(), src, W, H), src)
      expect(now.rim).toBeCloseTo(landing.rim, 1)
      expect(now.line).toBeCloseTo(landing.line, 1)
    })

  // (The fit was for one place, and its nearest edge was still dark 117 ms sooner than the original's.)
  it('begins no sooner than what was fitted by hand for a button at the left, and ends with it (#231)', () => {
    const { linger, rimFade, hairlineLinger, hairlineFade } = lingering(ring(), near.left, W, H)
    expect(linger).toBeGreaterThan(0.3)
    expect(linger).toBeLessThan(0.6)
    expect(hairlineLinger).toBeCloseTo(1, 0)
    expect(Math.abs(linger + rimFade - 2.2)).toBeLessThan(0.1)
    expect(Math.abs(linger + hairlineLinger + hairlineFade - 3.7)).toBeLessThan(0.1)
  })

  it('lingers longer the nearer the source is to an edge, and the wave is over no later', () => {
    let last = -Infinity
    for (const x of [864, 500, 300, 150, 65]) {
      const style = lingering(ring(), at(x, 500), W, H)
      expect(style.linger).toBeGreaterThanOrEqual(last)
      expect(duration(style)).toBeCloseTo(duration(ring()), 6)
      last = style.linger
    }
  })

  it('still fades where the ring takes longer to cross than the glow lasts', () => {
    const style = lingering(ring({ travel: 60 }), near.left, W, H)
    expect(style.rimFade).toBeGreaterThan(0.5)
    expect(style.hairlineFade).toBeGreaterThan(0.5)
    for (const time of timesOf(style)) expect(Number.isFinite(time)).toBe(true)
  })
})
