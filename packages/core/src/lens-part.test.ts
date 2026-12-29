import { describe, expect, it } from 'vitest'

import type { LensGlass, LensPart } from './lens-look.ts'
import { drawnOf, partOf } from './lens-part.ts'
import { canvasOf, LensState, lensOf, type Box, type LensScene } from './tabs-lens.ts'

const DPR = 3
const box = (row: number): Box => ({ x: 170, y: 24 + 44 * row, w: 332, h: 40, r: null })
const target = box(4)
const scene: LensScene = {
  target,
  list: { width: 340, height: 224 },
  color: [1, 1, 1],
  surface: [1, 1, 1],
  dpr: DPR,
  light: { lightDir: [0, -1], lightMix: 0, light: undefined, glow: undefined },
}

/** The lens on each frame from the first tab to the last, and its whole canvas in device px. */
function travel(): { lens: LensGlass; size: { width: number; height: number } }[] {
  const state = new LensState()
  state.place(box(0))
  return Array.from({ length: 60 }, () => {
    state.slide(target, false, 1 / 60)
    const whole = canvasOf(state, scene)
    const lens = lensOf(state, scene, whole)
    if (lens === null) throw new Error('no lens')
    return { lens, size: { width: Math.round(whole.width * DPR), height: Math.round(whole.height * DPR) } }
  })
}

const parts = (): { part: LensPart; size: { width: number; height: number }; lens: LensGlass }[] => {
  const room = { width: 0, height: 0 }
  return travel().map(({ lens, size }) => ({ part: partOf(lens, lens, size, room), size, lens }))
}

describe('partOf', () => {
  it('holds all that is drawn, inside the whole canvas, on every frame of a travel', () => {
    for (const { part, size } of parts()) {
      const { drawn, canvas } = part
      expect(canvas.x).toBeGreaterThanOrEqual(0)
      expect(canvas.y).toBeGreaterThanOrEqual(0)
      expect(canvas.x + canvas.width).toBeLessThanOrEqual(size.width)
      expect(canvas.y + canvas.height).toBeLessThanOrEqual(size.height)
      expect(drawn.x).toBeGreaterThanOrEqual(canvas.x)
      expect(drawn.y).toBeGreaterThanOrEqual(canvas.y)
      expect(drawn.x + drawn.width).toBeLessThanOrEqual(canvas.x + canvas.width)
      expect(drawn.y + drawn.height).toBeLessThanOrEqual(canvas.y + canvas.height)
    }
  })

  it('has the lens itself in what is drawn', () => {
    for (const { part, size, lens } of parts()) {
      const { x, y, width, height } = part.drawn
      const [left, right] = [(lens.cx - lens.hx) * DPR, (lens.cx + lens.hx) * DPR]
      const [low, high] = [size.height - (lens.cy + lens.hy) * DPR, size.height - (lens.cy - lens.hy) * DPR]
      expect(x).toBeLessThanOrEqual(left)
      expect(x + width).toBeGreaterThanOrEqual(right)
      expect(y).toBeLessThanOrEqual(low)
      expect(y + height).toBeGreaterThanOrEqual(high)
    }
  })

  it('has room from the first frame for the lens as large as it gets', () => {
    const room = { width: 0, height: 0 }
    const frames = travel()
    const largest = {
      hx: Math.max(...frames.map(({ lens }) => lens.hx)),
      hy: Math.max(...frames.map(({ lens }) => lens.hy)),
    }
    const sizes = frames.map(({ lens, size }) => {
      const { canvas } = partOf(lens, { ...lens, ...largest }, size, room)
      return `${canvas.width} ${canvas.height}`
    })
    expect(new Set(sizes).size).toBe(1)
  })

  it('only grows, and starts on a whole CSS px from the top left', () => {
    let last = { width: 0, height: 0 }
    for (const { part, size } of parts()) {
      const { x, y, width, height } = part.canvas
      expect(width).toBeGreaterThanOrEqual(last.width)
      expect(height).toBeGreaterThanOrEqual(last.height)
      // (Or it ends where the whole canvas does.)
      expect([x % DPR, size.width - x - width]).toContain(0)
      expect([(size.height - y - height) % DPR, y]).toContain(0)
      last = { width, height }
    }
  })
})

describe('drawnOf', () => {
  it('starts at an even pixel, and is the lens and its rim alone where there is no shadow', () => {
    for (const { lens, size } of travel()) {
      const bare = drawnOf({ ...lens, shadow: 0 }, size.width, size.height)
      const shaded = drawnOf({ ...lens, shadow: 1, strength: 1 }, size.width, size.height)
      expect([bare.x % 2, bare.y % 2]).toEqual([0, 0])
      expect(bare.height).toBeLessThanOrEqual(2 * lens.hy * DPR + 4 + 3)
      expect(shaded.height).toBeGreaterThan(bare.height)
    }
  })
})
