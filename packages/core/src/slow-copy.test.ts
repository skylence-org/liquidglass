import { describe, expect, it } from 'vite-plus/test'

import type { LookInput } from './look.ts'
import { Copies, putStep } from './slow-copy.ts'

const look = (dpr: number): LookInput => ({ width: 200, height: 200, dpr, radius: 24, surface: [1, 1, 1] })

/** A page's surface and its copies, and glass drawn as the renderer draws it; the cost of each copy, in ms, is given. */
function page() {
  let now = 0
  let cost = 0
  const copies = new Copies({ now: () => now }, () => {
    now += cost
    return 'drawn'
  })
  const surface = { width: 1, height: 1 } as OffscreenCanvas
  const told: HTMLCanvasElement[] = []
  copies.onSharpened((canvas) => {
    told.push(canvas)
  })
  /** One glass, square and `size` CSS px wide with no room round it. `draw` returns the resolution of each frame. */
  const glass = (size = 200, dpr = 2) => {
    const target = {} as HTMLCanvasElement
    const full = look(dpr)
    const once = (ms: number): number => {
      const drawn = copies.of(target, full)
      const px = size * drawn.dpr
      copies.fit(surface, px, px)
      cost = ms
      copies.handOff(surface, target, px, px, drawn === full)
      return drawn.dpr
    }
    const draw = (...costs: number[]): number[] => costs.map((ms) => once(ms))
    // (As the renderer does: a glass that rests is drawn once more, and its copy costs nothing here.)
    const rest = (): number => {
      let drawn = 0
      copies.rest(target, () => {
        drawn = copies.of(target, full).dpr
      })
      return drawn
    }
    return { draw, rest }
  }
  return { copies, surface, told, glass }
}

describe('Copies', () => {
  it('steps down after three slow copies, and back up at rest', () => {
    const { told, glass } = page()
    const { draw, rest } = glass()
    expect(draw(8, 8, 8, 2, 2)).toEqual([2, 2, 2, 1, 1])
    expect(rest()).toBe(2)
    expect(told).toHaveLength(1)
    expect(draw(8, 2)).toEqual([2, 1])
  })

  it('stays as it is where the copy is fast', () => {
    const { told, glass } = page()
    const { draw, rest } = glass()
    expect(draw(0.02, 0.02, 0.02, 0.02, 0.02)).toEqual([2, 2, 2, 2, 2])
    expect(rest()).toBe(2)
    expect(told).toHaveLength(0)
  })

  it('takes more than a spike to come on', () => {
    const { draw } = page().glass()
    expect(draw(40, 0.02, 0.02, 40, 40, 0.02, 0.02, 0.02)).toEqual(Array.from({ length: 8 }, () => 2))
  })

  it('takes three copies in full that cost nothing to go off', () => {
    const { draw, rest } = page().glass()
    draw(8, 8, 8)
    // What a copy at the lower resolution costs does not count.
    expect(draw(0.02, 0.02, 0.02, 0.02, 0.02)).toEqual([1, 1, 1, 1, 1])
    const wakes = [0, 0, 0, 0].map((ms) => {
      rest()
      return draw(ms, ms)
    })
    expect(wakes).toEqual([
      [2, 1],
      [2, 1],
      [2, 2],
      [2, 2],
    ])
  })

  it('keeps the surface as small as each glass where copies from a larger one are slow, until every glass rests', () => {
    const { copies, surface, glass } = page()
    const large = glass()
    const small = glass(50)
    large.draw(8)
    const sizes = [3, 3, 3, 0.3, 0.3].map((ms) => {
      small.draw(ms)
      return surface.width
    })
    expect(sizes).toEqual([448, 448, 448, 128, 128])
    // Its copies from the larger surface say nothing of its own: it is drawn in full.
    expect(small.draw(0.3)).toEqual([2])
    large.draw(8)
    expect(surface.width).toBe(448)
    copies.idle()
    small.draw(3)
    expect(surface.width).toBe(448)
  })

  it('hears copies of 1.7 ms as slow on a clock that tells whole ms', () => {
    const { draw } = page().glass()
    expect(draw(2, 1, 2, 2, 1, 2).at(-1)).toBe(1)
  })

  it('leaves the surface as large as the largest glass where copies are fast', () => {
    const { surface, glass } = page()
    glass().draw(0.02)
    glass(50).draw(0.02, 0.02, 40, 0.02, 0.02)
    expect(surface.width).toBe(448)
  })

  it('leaves a screen of one device pixel per CSS pixel alone', () => {
    const { draw } = page().glass(200, 1)
    expect(draw(8, 8, 8, 8, 8)).toEqual([1, 1, 1, 1, 1])
  })
})

/** What putStep writes. */
function written(full: LookInput, drawn: LookInput): Record<string, number> {
  const put: Record<string, number> = {}
  putStep(full, drawn, (name, value) => {
    put[name] = value
  })
  return put
}

describe('putStep', () => {
  it('reads the picture as many mip levels down as the glass is drawn smaller', () => {
    const full = look(2)
    expect(written(full, { ...full, dpr: 1 })).toEqual({ uBackSkip: -1, uRimWidth: 1 })
  })

  it('keeps the rim of small glass, a line as thin as the screen allows, as wide as it is at rest', () => {
    const full = { ...look(2), width: 120, height: 48 }
    expect(written(full, { ...full, dpr: 1 })['uRimWidth']).toBeCloseTo(0.5)
  })

  it('writes nothing for glass drawn in full', () => {
    const full = look(2)
    expect(written(full, full)).toEqual({})
  })
})
