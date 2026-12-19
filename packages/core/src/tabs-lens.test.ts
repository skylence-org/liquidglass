import { describe, expect, it } from 'vite-plus/test'

import { lookUniforms, type Uniform } from './look.ts'
import recorded from './tabs.json' with { type: 'json' }
import { canvasOf, lensOf, LensState, type LensScene } from './tabs-lens.ts'

// Frames of the glass shader's uniforms for Liquid Glass UI's GlassTabs (their harness's /tabs.html,
// md, light, dpr 1), recorded with tools/reference/tabs.mjs while a press is held on the selected tab:
// the lens opening from frosted to clear, then resting. The lens's light is the page's (motion.ts and
// pose.ts work it out, motion.test.ts checks it): it is given to ours as recorded.
const selected = recorded.geometry.items.find((item) => item.selected) ?? { x: 0, w: 0, h: 0 }
const LIST = recorded.geometry.root
const TAB = { x: selected.x - LIST.x + selected.w / 2, y: 20, w: selected.w, h: selected.h, r: null }
const CASES = recorded.frames.map((frame) => ({
  name: `t=${frame.t}`,
  values: frame.values as Record<string, Uniform>,
}))

const f32 = (v: Uniform): Uniform =>
  Array.isArray(v) ? v.map((x: number) => Math.fround(x) + 0) : Math.fround(v as number) + 0

/** Ours for a recorded frame: its press read from how far it swells the lens, the rest from the lens's own numbers. */
function ours(values: Record<string, Uniform>): Record<string, Uniform> {
  const state = new LensState()
  state.place(TAB)
  const half = values['uHalf'] as number[]
  const unit = TAB.h / 80
  state.press.x = (((half[1] ?? 0) * unit) / (TAB.h / 2) - 1) / 0.35
  const light = values['uLight'] as number[]
  const scene: LensScene = {
    target: TAB,
    list: { width: LIST.width, height: LIST.height },
    color: [1, 1, 1],
    surface: [1, 1, 1],
    dpr: 1,
    light: {
      lightDir: values['uLightDir'] as [number, number],
      lightMix: values['uLightMix'] as number,
      light:
        (light[3] ?? 0) > 0
          ? [(light[0] ?? 0) * unit, (light[1] ?? 0) * unit, (light[2] ?? 0) * unit, light[3] ?? 0]
          : undefined,
      glow: undefined,
    },
  }
  const canvas = canvasOf(state, scene)
  const lens = lensOf(state, scene, canvas)
  if (lens === null) throw new Error('no lens')
  const input = {
    width: canvas.width,
    height: canvas.height,
    dpr: 1,
    radius: 0,
    surface: [1, 1, 1] as [number, number, number],
    lens,
  }
  return Object.fromEntries(Object.entries(lookUniforms(input)).map(([k, v]) => [k, f32(v)]))
}

// (Their two morph pictures are samplers ours does not have.)
const SKIPPED = new Set(['uWas', 'uNext'])

/** The uniforms of `want` that `got` does not give within a float32's rounding. */
function differing(want: Record<string, Uniform>, got: Record<string, Uniform>): string[] {
  const wrong: string[] = []
  for (const [name, expected] of Object.entries(want).filter(([k]) => !SKIPPED.has(k))) {
    const a = [expected].flat()
    const b = [got[name]].flat()
    const same =
      a.length === b.length && a.every((x, i) => Math.abs(x - (b[i] ?? Number.NaN)) <= 2e-3 * Math.max(1, Math.abs(x)))
    if (!same) wrong.push(`${name}: want ${JSON.stringify(expected)} got ${JSON.stringify(got[name])}`)
  }
  return wrong
}

describe('the lens of tabs', () => {
  it.each(CASES)('is drawn as theirs is: $name', ({ values }) => {
    expect(differing(values, ours(values))).toEqual([])
  })
})
