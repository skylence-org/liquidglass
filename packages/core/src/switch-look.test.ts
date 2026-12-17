import { describe, expect, it } from 'vite-plus/test'

import recorded from './switch.json' with { type: 'json' }
import { DEFAULTS, lensOf, stepSwitch, switchState } from './switch-lens.ts'
import { deviceSize, frameOf, lensBlock, TOKENS, writeLens, type LensBlock } from './switch-look.ts'

// The Lens block Liquid Glass UI's Switch gives its shader (their harness's /switch.html, md, read
// back from its uniform buffer with tools/reference/switch.mjs): at rest off and on (`rest`,
// `CHECKED=1 rest`) and held down until it rests (the last frame of `press`), light and dark, at 1
// and 2 device px per CSS px. The cursor light and the light under a press are the page's, not the
// lens's: they are left out (switch.spec.ts compares them, frame by frame).
const PAGE = new Set(['uLightDir', 'uLightMix', 'uLight'])

/** A value as a float32 block keeps it. */
const f32 = (v: number | number[]): number | number[] =>
  Array.isArray(v) ? v.map((x) => Math.fround(x)) : Math.fround(v)

/** A recorded block without what the page gives it. */
const lensPart = (block: Record<string, number | number[]>): Record<string, number | number[]> =>
  Object.fromEntries(Object.entries(block).filter(([k]) => !PAGE.has(k)))

/** The cases recorded: their name's parts, and the block. */
const cases = Object.entries(recorded).map(([name, block]) => {
  const [state = '', scheme = 'light', dpr = '1'] = name.split(' ')
  return {
    name,
    on: state === 'on',
    pressed: state === 'pressed',
    scheme: scheme === 'dark' ? ('dark' as const) : ('light' as const),
    dpr: Number(dpr),
    block,
  }
})

/** Ours for a case, as a float32 block keeps it. */
function ours(on: boolean, pressed: boolean, scheme: 'light' | 'dark', dpr: number): Record<string, number | number[]> {
  const s = switchState(on)
  if (pressed) {
    // Held down: the press springs on 16 ms frames (the first after a rest steps 1/60 s), and the
    // last frame drawn is the last on which it still moved.
    s.pressed = true
    let last = { ...s, pos: { ...s.pos }, press: { ...s.press } }
    for (let dt = 1 / 60, t = 0; t < 1.2; t += dt, dt = 0.016) {
      if (!stepSwitch(s, on, dt, false, DEFAULTS.knobBounce)) break
      last = { ...s, pos: { ...s.pos }, press: { ...s.press } }
    }
    Object.assign(s, last)
  }
  const frame = frameOf('md')
  const [width, height] = deviceSize(frame, dpr)
  const u: LensBlock = lensBlock()
  writeLens(u, lensOf(s, DEFAULTS), { width, height, unit: frame.unit, dpr }, '', TOKENS[scheme])
  return Object.fromEntries(
    Object.entries(u)
      .filter(([k]) => !PAGE.has(k))
      .map(([k, v]) => [k, f32(v)]),
  )
}

describe('the switch lens, against the block Liquid Glass UI gives its shader', () => {
  it.each(cases)('$name', ({ on, pressed, scheme, dpr, block }) => {
    expect(ours(on, pressed, scheme, dpr)).toEqual(lensPart(block))
  })
})
