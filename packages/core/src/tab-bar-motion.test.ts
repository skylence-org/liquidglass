import { describe, expect, it } from 'vite-plus/test'

import recorded from './tab-bar-motion.json' with { type: 'json' }
import { TabBarMotion, type Point, type TabBarFrame } from './tab-bar-motion.ts'

// Liquid Glass UI's GlassTabBar at 60 frames a second, recorded with tools/reference/tab-bar-motion.mjs.
type Act = { at: number; press?: Point[]; move?: Point[]; release?: boolean[]; select?: number[] }
type Recorded = { off?: number; acts: Act[]; chosen: number; frames: number[][] }

const SEQUENCES = Object.entries(recorded.sequences as Record<string, Recorded>)
const { w, h, slots } = recorded.size

const numbers = ({ bar, lens, up, size, moving }: TabBarFrame): number[] => [
  bar.x,
  bar.y,
  bar.sx,
  bar.sy,
  lens.x,
  lens.w,
  lens.grow,
  lens.sy,
  up,
  size,
  moving ? 1 : 0,
]
const NAMES = ['bar.x', 'bar.y', 'bar.sx', 'bar.sy', 'x', 'w', 'grow', 'sy', 'up', 'size', 'moving']

function act(motion: TabBarMotion, { press, move, release, select }: Act): void {
  if (press?.[0]) motion.press(press[0])
  if (move?.[0]) motion.move(move[0])
  if (release?.[0] !== undefined) motion.release(release[0])
  if (select?.[0] !== undefined) motion.select(select[0])
}

const barOf = (off?: number): TabBarMotion =>
  new TabBarMotion({ w, h, slots: slots.map((slot, i) => ({ x: slot.x, w: slot.w, off: i === off })) }, 0)

/** Plays a recording on ours: every number further from theirs than a rounding, and the tab it ends on. */
function play({ off, acts, frames }: Recorded): { wrong: string[]; chosen: number } {
  const motion = barOf(off)
  const theirs = new Map(frames.map(([at = 0, ...values]) => [at, values]))
  const wrong: string[] = []
  for (let n = 0; n <= Math.max(...theirs.keys()); n++) {
    for (const one of acts.filter(({ at }) => at === n)) act(motion, one)
    const ours = numbers(motion.step(1 / 60))
    for (const [i, v] of theirs.get(n)?.entries() ?? []) {
      const mine = ours[i] ?? Number.NaN
      if (!(Math.abs(mine - v) < 1e-4)) wrong.push(`frame ${n}: ${NAMES[i]} ${mine}, theirs ${v}`)
    }
  }
  return { wrong: wrong.slice(0, 8), chosen: motion.selected }
}

describe('TabBarMotion', () => {
  it.each(SEQUENCES)('moves as theirs does: %s', (_name, sequence) => {
    expect(play(sequence)).toEqual({ wrong: [], chosen: sequence.chosen })
  })

  it('is still while a press is held still, and at rest once it has landed', () => {
    const motion = barOf()
    expect(motion.press({ x: 47, y: 31 })).toBe(true)
    let frame = motion.step(1 / 60)
    for (let n = 0; n < 240; n++) frame = motion.step(1 / 60)
    expect(frame).toMatchObject({ moving: true, still: true })
    motion.release(true)
    for (let n = 0; n < 240; n++) frame = motion.step(1 / 60)
    expect(frame).toMatchObject({ moving: false, still: true, up: 0, bar: { x: 0, y: 0, sx: 1, sy: 1 } })
  })

  it('a press on a disabled tab, or beside the tabs, is not taken', () => {
    const motion = barOf(2)
    expect(motion.press({ x: 224, y: 31 })).toBe(false)
    expect(motion.press({ x: -10, y: 31 })).toBe(false)
    expect(motion.held).toBe(false)
  })
})
