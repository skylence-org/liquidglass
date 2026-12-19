import { describe, expect, it } from 'vite-plus/test'

import badge from './badge.json' with { type: 'json' }
import { deviceHeight, deviceWidth, lookUniforms, roomFor, type LookInput, type Rgb, type Uniform } from './look.ts'
import { aimOf } from './pose.ts'

const list = (v: Uniform | readonly number[] | undefined): number[] =>
  v === undefined ? [] : typeof v === 'number' ? [v] : [...v]

/** Every value as a list, rounded to 6 places, for the names given. */
function rounded(
  values: Record<string, Uniform | readonly number[] | undefined>,
  names: string[],
): Record<string, number[]> {
  return Object.fromEntries(names.map((name) => [name, list(values[name]).map((v) => Math.round(v * 1e6) / 1e6)]))
}

const inputOf = (c: {
  input: { width: number; height: number; dpr: number; radius: number; surface: number[] }
}): LookInput => ({
  ...c.input,
  surface: c.input.surface as unknown as Rgb,
  badge: true,
})

// What the engine sent for Liquid Glass UI's GlassBadge (badge.json, from dump.mjs of
// harness/badge.html).
describe('lookUniforms, badge', () => {
  it.each(Object.entries(badge.cases))("gives the shader what Liquid Glass UI's engine gives its badge: %s", (_, c) => {
    const names = Object.keys(c.engine)
    expect(rounded(lookUniforms(inputOf(c)), names)).toEqual(rounded(c.engine, names))
  })

  // The rim light's lean to the mouse (their `cursorLight`): dump.mjs with MOUSE=300,200 and 100,171 on a
  // badge whose centre is at 112, 171, the cursor light brought in as far as it had come in 2.5 s.
  it.each([
    ['a mouse to the lower right', 188, 29, 0.957333243246154, [0.9876883405951378, 0.15643446504023087]],
    ['a mouse over its left end', -12, 0, 0.9482885023780696, [-1, 1.2246467991473532e-16]],
  ])('leans its rim to the mouse as theirs does: %s', (_, dx, dy, mix, dir) => {
    const aim = aimOf(dx, dy, mix)
    expect(aim.dir).toEqual(dir)
    expect(aim.mix).toBe(mix)
  })

  it('keeps its rim light still where the mouse is not on the page', () => {
    expect(aimOf(40, 40, 0)).toEqual({ dir: [Math.cos(-Math.PI / 2), -1], mix: 0 })
  })

  it('keeps the room their badge keeps: 6 px beside it, 8 above and 0.9 of its height and 6 below', () => {
    const input = inputOf(badge.cases['light page, 64 × 22, dpr 1'])
    expect(roomFor(input)).toEqual({ x: 6, top: 8, bottom: 26 })
    expect([deviceWidth(input), deviceHeight(input)]).toEqual([76, 56])
  })
})
