import { describe, expect, it } from 'vite-plus/test'

import recorded from './checkbox.json' with { type: 'json' }
import {
  checkboxState,
  DEFAULTS,
  frameOf,
  lensOf,
  RADII,
  stepCheckbox,
  type CheckboxShape,
  type CheckboxSize,
} from './checkbox-look.ts'
import { deviceSize, lensBlock, TOKENS, writeLens, type LensBlock } from './switch-look.ts'

// The Lens block Liquid Glass UI's Checkbox gives its shader (their harness's /checkbox.html, read
// back from its uniform buffer with tools/reference/checkbox.mjs): at rest unchecked and checked
// (`rest`, `CHECKED=1 rest`) and held down until it rests (the last frame of `press`), light and
// dark, at 1 and 2 device px per CSS px, round and rounded, small, medium and large. The cursor
// light and the light under a press are the page's, not the lens's: they are left out
// (checkbox.spec.ts compares them, frame by frame).
const PAGE = new Set(['uLightDir', 'uLightMix', 'uLight'])

/** A value as a float32 block keeps it. */
const f32 = (v: number | number[]): number | number[] =>
  Array.isArray(v) ? v.map((x) => Math.fround(x)) : Math.fround(v)

/** A recorded block without what the page gives it. */
const lensPart = (block: Record<string, number | number[]>): Record<string, number | number[]> =>
  Object.fromEntries(Object.entries(block).filter(([k]) => !PAGE.has(k)))

/** The cases recorded: their name's parts (state, size, shape, scheme, dpr), and the block. */
const cases = Object.entries(recorded).map(([name, block]) => {
  const [state = '', size = 'md', shape = 'rounded', scheme = 'light', dpr = '1'] = name.split(' ')
  return {
    name,
    on: state === 'on',
    pressed: state === 'pressed',
    size: size as CheckboxSize,
    shape: shape as CheckboxShape,
    scheme: scheme === 'dark' ? ('dark' as const) : ('light' as const),
    dpr: Number(dpr),
    block,
  }
})

/** Ours for a case, as a float32 block keeps it. */
function ours(c: (typeof cases)[number]): Record<string, number | number[]> {
  const s = checkboxState(c.on)
  if (c.pressed) {
    // Held down: the press springs on 16 ms frames (the first after a rest steps 1/60 s), and the
    // last frame drawn is the last on which it still moved.
    s.pressed = true
    let last = { ...s, fill: { ...s.fill }, press: { ...s.press } }
    for (let dt = 1 / 60, t = 0; t < 1.2; t += dt, dt = 0.016) {
      if (!stepCheckbox(s, c.on, dt, false)) break
      last = { ...s, fill: { ...s.fill }, press: { ...s.press } }
    }
    Object.assign(s, last)
  }
  const frame = frameOf(c.size)
  const [width, height] = deviceSize(frame, c.dpr)
  const u: LensBlock = lensBlock()
  const tokens = TOKENS[c.scheme]
  writeLens(u, lensOf(s, RADII[c.shape], DEFAULTS.swell), { width, height, unit: frame.unit, dpr: c.dpr }, '', tokens, [
    tokens.frostCenter,
    tokens.frostEdge,
  ])
  return Object.fromEntries(
    Object.entries(u)
      .filter(([k]) => !PAGE.has(k))
      .map(([k, v]) => [k, f32(v)]),
  )
}

describe('the checkbox lens, against the block Liquid Glass UI gives its shader', () => {
  it.each(cases)('$name', (c) => {
    expect(ours(c)).toEqual(lensPart(c.block))
  })
})
