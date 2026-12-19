import { describe, expect, it } from 'vite-plus/test'

import { BudRow } from './droplets.ts'
import fixture from './search.json' with { type: 'json' }

// Liquid Glass UI's GlassSearch (bilalgursen/liquid-glass at ce60ac1) in its harness, a 320 x 48 field with
// three droplets, on Playwright's clock after 2 s of focus: every drawn frame of the layers budding off
// (tools/reference/search.mjs theirs apart). Only uHalf, uBodyX, uDropCount and uDrops[0..2] change.
type Values = Record<string, number[]>
const UNIT = 48 / 120

function frames(): { t: number; values: Values }[] {
  const { first, frames: later } = fixture.apart
  let values: Values = first.values
  return [
    { t: first.t, values },
    ...later.map((f) => {
      values = { ...values, ...(f.changed as Values) }
      return { t: f.t, values }
    }),
  ]
}

/** What theirs drew in this frame, in design units: the body's end, its half width, then each droplet. */
function recorded(values: Values): number[] {
  const count = values['uDropCount']![0]!
  const drops = Array.from({ length: count }, (_, i) => values[`uDrops[${i}]`]!).flat()
  return [values['uBodyX']![0]!, values['uHalf']![0]!, count, ...drops]
}

/** The same from the row, in design units. */
function replayed(bud: BudRow): number[] {
  const shape = bud.shape(48)
  const drops = shape.drops.flatMap((d) => [d.x, d.y, d.r, d.k].map((v) => v / UNIT))
  return [-shape.pull / 2 / UNIT, (160 - shape.pull / 2) / UNIT, shape.drops.length, ...drops]
}

/**
 * Plays the row through 60 frames from the one theirs began to pull back in. The droplets rest where
 * their buttons are laid out: 48 px each, 8 px apart from the field's end (1 px of border), the nearest
 * the body first. The first frame after the field was at rest is 1/60 s (the loop's); the rest are
 * Playwright's 16 ms.
 */
function replay(): { worst: number; compared: number } {
  const all = frames()
  const first = all.find((f) => f.values['uBodyX']![0] !== 0)!
  const bud = new BudRow()
  bud.place(
    [23, 79, 135].map((x) => ({ x, y: 1, r: 24 })),
    320,
  )
  let worst = 0
  let compared = 0
  for (let j = 0; j < 60; j++) {
    bud.step(j === 0 ? 1 / 60 : 0.016, true)
    const theirs = all.find((f) => f.t === first.t + j * 16)
    if (theirs === undefined) continue
    const want = recorded(theirs.values)
    const got = replayed(bud)
    compared++
    worst = Math.max(
      worst,
      want.length === got.length ? Math.max(...got.map((v, i) => Math.abs(v - want[i]!))) : Infinity,
    )
  }
  return { worst, compared }
}

describe('a row of droplets against theirs', () => {
  it('buds the three droplets off as theirs do, frame by frame', () => {
    const { worst, compared } = replay()
    expect(compared).toBeGreaterThanOrEqual(60)
    expect(worst).toBeLessThan(1e-6)
  })
})
