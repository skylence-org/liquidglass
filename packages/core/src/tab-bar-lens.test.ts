import { describe, expect, it } from 'vite-plus/test'

import { lookUniforms, type Uniform } from './look.ts'
import recorded from './tab-bar-lens.json' with { type: 'json' }
import { canvasOf, lensOf } from './tab-bar-lens.ts'
import { TabBarMotion, type TabBarFrame } from './tab-bar-motion.ts'

// The uniforms Liquid Glass UI's GlassTabBar draws its lens with, at the moments of tools/reference/tab-bar.mjs (a bar of
// 360 x 62 at 40, 170, light, dpr 2). Where its light leans and shines is the page's (pose.ts): given to ours as recorded.
const BAR = { w: 360, h: 62 }
const TABS = 4
const EACH = (BAR.w - 16) / TABS
const slots = Array.from({ length: TABS }, (_, i) => ({ x: 8 + EACH * (i + 0.5), w: EACH + 8 }))

type Moment = { name: string; frame: number; values: Record<string, Uniform> }
const MOMENTS = recorded as unknown as Moment[]

/** Where the pointer is on each frame of the script, from the bar's corner. */
function pointerAt(frame: number): { x: number; y: number } {
  const slow = Math.min(Math.max(frame - 46, 0), 20) / 20
  const fast = Math.min(Math.max(frame - 66, 0), 20) / 20
  return { x: 50 + 140 * slow + 300 * fast, y: 30 + 40 * fast }
}

/** Ours on a frame of the script: pressed before the first, dragged from the 46th, let go before the 97th. */
function frameOf(last: number): TabBarFrame {
  const motion = new TabBarMotion({ ...BAR, slots }, 0)
  motion.press(pointerAt(0))
  // (A loop that wakes takes its first frame for one of 60 a second.)
  let frame = motion.step(1 / 60)
  for (let n = 2; n <= last; n++) {
    if (n > 46 && n <= 86) motion.move(pointerAt(n))
    if (n === 97) motion.release(true)
    frame = motion.step(0.016)
  }
  return frame
}

const flat = (v: Uniform | undefined): number[] => (v === undefined ? [] : [v].flat())

function apart(theirs: Record<string, Uniform>, frame: TabBarFrame): string[] {
  const light = flat(theirs['uLight'])
  const unit = (BAR.h - 8) / 80
  const lens = lensOf(frame, {
    size: BAR,
    glass: { x: -35, y: -10, width: 430, height: 126 },
    pill: [0, 0, 0, 0.075],
    surface: [1, 1, 1],
    dark: false,
    dpr: 2,
    light: {
      lightDir: theirs['uLightDir'] as [number, number],
      lightMix: theirs['uLightMix'] as number,
      light:
        (light[3] ?? 0) > 0
          ? [(light[0] ?? 0) * unit, (light[1] ?? 0) * unit, (light[2] ?? 0) * unit, light[3] ?? 0]
          : undefined,
    },
  })
  const { width, height } = canvasOf(BAR)
  const ours = lookUniforms({ width, height, dpr: 2, radius: 0, surface: [1, 1, 1], lens })
  return Object.entries(ours).flatMap(([name, value]) => {
    const was = flat(theirs[name])
    const same = flat(value).every((v, i) => Math.abs(v - (was[i] ?? v)) <= 2e-3 * Math.max(1, Math.abs(v)))
    return same ? [] : [`${name}: ${String(value)}, theirs ${String(theirs[name])}`]
  })
}

describe('the lens of a tab bar', () => {
  it.each(MOMENTS)('is drawn with their numbers: $name', ({ frame, values }) => {
    expect(apart(values, frameOf(frame))).toEqual([])
  })
})
