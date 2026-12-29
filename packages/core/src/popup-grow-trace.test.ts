import { describe, expect, it } from 'vite-plus/test'

import { Grow } from './popup-grow.ts'
import fixture from './popup-grow.json' with { type: 'json' }

// Liquid Glass UI's GlassMenu (bilalgursen/liquid-glass at 1517fee) in its harness, on Playwright's clock: every drawn frame of
// the shape that its glass has on the way from the button to the menu and back (tools/reference/popup.mjs).
const box = ([left, top, width, height]: number[]) => ({ left: left!, top: top!, width: width!, height: height! })

/** The farthest any side or corner of ours is from theirs, in px, over the frames that both have. */
function worst({ steps, button, popup, radius, frames }: (typeof fixture)['down']): { px: number; compared: number } {
  const from = box(button)
  const pill = {
    cx: from.left + from.width / 2,
    cy: from.top + from.height / 2,
    hx: from.width / 2,
    hy: from.height / 2,
    r: from.height / 2,
  }
  const theirs = new Map(frames.map(([ms, ...shape]) => [ms, shape]))
  const grow = new Grow()
  let [ms, px, compared, moving] = [0, 0, 0, false]
  for (const step of steps.split(',')) {
    const [what, long] = step.split(':')
    for (const end = ms + Number(long); ms < end;) {
      ms += 16
      // (The first frame after a rest is the loop's 1/60 s. Theirs still ran, for its light, as the menu was shut.)
      moving = grow.step(what === 'open' && !moving ? 1 / 60 : 0.016, what === 'open', 'default')
      const want = theirs.get(ms)
      if (!moving || want === undefined) continue
      const { cx, cy, hx, hy, r } = grow.shape(pill, box(popup), radius)
      const [x, y, w, h, corner] = want as [number, number, number, number, number]
      // (The shader's corners end half a px short of a full half circle.)
      const round = Math.min(r, hx - 0.5, hy - 0.5) - corner
      const sides = [cx - hx - (x - w), cx + hx - (x + w), cy - hy - (y - h), cy + hy - (y + h), round]
      px = Math.max(px, ...sides.map((v) => Math.abs(v)))
      compared++
    }
  }
  return { px, compared }
}

it('out of a button with corners of its own the glass starts with those', () => {
  const button = { cx: 100, cy: 60, hx: 60, hy: 20, r: 8 }
  const grow = new Grow()
  const to = { left: 40, top: 88, width: 176, height: 172 }
  expect(grow.shape(button, to, 24).r).toBeCloseTo(8)
  let most = 0
  for (let i = 0; i < 15; i++) {
    grow.step(0.016, true, 'default')
    const { r, hx, hy } = grow.shape(button, to, 24)
    most = Math.max(most, r / Math.min(hx, hy))
  }
  // (On the way it is the same round shape as out of a pill.)
  expect(most).toBeGreaterThan(0.99)
})

describe('the growing menu against a recording of theirs', () => {
  it.each(['down', 'right', 'up', 'reversed'] as const)('%s: every side and corner', (name) => {
    const { px, compared } = worst(fixture[name])
    expect(compared).toBeGreaterThan(50)
    expect(px).toBeLessThan(0.05)
  })
})
