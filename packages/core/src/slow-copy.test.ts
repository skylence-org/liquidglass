import { describe, expect, it } from 'vite-plus/test'

import { Copies } from './slow-copy.ts'

/** A page's surface, and glass drawn on it as the renderer draws it; the cost of each copy, in ms, is given. */
function page() {
  let now = 0
  let cost = 0
  const copies = new Copies({ now: () => now }, () => {
    now += cost
    return 'drawn'
  })
  const surface = { width: 1, height: 1 } as OffscreenCanvas
  /** Draws a glass `px` device px square, once for each cost. Returns the surface's width at each copy. */
  const draw = (px: number, ...costs: number[]): number[] =>
    costs.map((ms) => {
      copies.fit(surface, px, px)
      cost = ms
      copies.handOff(surface, {} as HTMLCanvasElement, px, px)
      return surface.width
    })
  return { copies, draw }
}

describe('Copies', () => {
  it('keeps the surface as small as each glass where copies from a larger one are slow, until every glass rests', () => {
    const { copies, draw } = page()
    draw(400, 8)
    expect(draw(100, 3, 3, 3, 0.3, 0.3)).toEqual([448, 448, 448, 128, 128])
    expect(draw(400, 8)).toEqual([448])
    expect(draw(100, 0.3)).toEqual([128])
    draw(400, 8)
    copies.idle()
    expect(draw(100, 3)).toEqual([448])
  })

  it('hears copies of 1.7 ms as slow on a clock that tells whole ms', () => {
    const { draw } = page()
    draw(400, 2)
    expect(draw(100, 1, 2, 2, 1, 2, 2).at(-1)).toBe(128)
  })

  it('leaves the surface as large as the largest glass where copies are fast, also after a spike', () => {
    const { draw } = page()
    draw(400, 0.02)
    expect(draw(100, 0.02, 40, 0.02, 40, 40, 0.02, 0.02)).toEqual(Array.from({ length: 7 }, () => 448))
  })
})
