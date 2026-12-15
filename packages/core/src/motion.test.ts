import { describe, expect, it } from 'vite-plus/test'

import { lookUniforms, type Uniform } from './look.ts'
import { Motion, stepSpring } from './motion.ts'
import { bodyOf, poseOf, scaleOf, stepCursor, type Cursor } from './pose.ts'
import double from './traces/double.json' with { type: 'json' }
import hoverPress from './traces/hover-press.json' with { type: 'json' }
import reduced from './traces/reduced.json' with { type: 'json' }

// Liquid Glass UI's button glass (bilalgursen/liquid-glass at ce60ac1), 240 × 80 at (80, 160) on a
// white page, hovered and pressed 30 px right of its centre and 10 above it on Playwright's clock,
// one 16 ms frame at a time: every uniform that changed, frame by frame (tools/reference/trace.mjs
// and fixture.mjs).
type Trace = {
  glass: { x: number; y: number; width: number; height: number }
  pointer: { x: number; y: number }
  reduced: boolean
  /** [frame, 'move' | 'down' | 'up']: before which frame the pointer did what. */
  events: (number | string)[][]
  names: string[]
  frames: number[][][]
}

const TRACES: Record<string, Trace> = {
  'hover-press': hoverPress,
  double,
  reduced,
}

/**
 * Plays the trace's pointer through the model as the engine's frame loop does: a frame steps the
 * cursor light and the glass, then reads its body, lets the light under a held press come onto it,
 * and draws. The first frame after a rest steps 1/60 s, the others the 16 ms between them.
 */
function replay(trace: Trace): Record<string, Uniform>[] {
  const motion = new Motion()
  const cursor: Cursor = { x: 0, y: 0, active: false, mix: 0 }
  const { width, height } = trace.glass
  const cx = trace.glass.x + width / 2
  const cy = trace.glass.y + height / 2
  const dx = trace.pointer.x - cx
  const dy = trace.pointer.y - cy
  let held = false
  let idle = true
  const draw = (): Record<string, Uniform> => {
    const body = bodyOf(motion, width, height)
    let relit = false
    if (held && !motion.light.press && Math.abs(dx) <= body.half[0] && Math.abs(dy) <= body.half[1]) {
      motion.lightAt(dx, dy)
      relit = true
    }
    const pose = poseOf(motion, body, [1, 1, 1], { dx: cursor.x - cx, dy: cursor.y - cy, mix: cursor.mix })
    if (relit) idle = false
    return lookUniforms({ width, height, dpr: 1, radius: 9999, surface: [1, 1, 1], pose })
  }
  const frames = [draw()]
  for (let i = 1; i < trace.frames.length; i++) {
    for (const [at, kind] of trace.events) {
      if (at !== i) continue
      if (kind === 'move') {
        cursor.x = trace.pointer.x
        cursor.y = trace.pointer.y
        cursor.active = true
        motion.hovered = true
      } else if (kind === 'down') {
        motion.pressed = true
        const scale = motion.scale.x
        motion.flashAt(dx, dy, { halfWidth: (width * scale) / 2, halfHeight: (height * scale) / 2, width, height }, 1)
        held = true
      } else {
        motion.pressed = false
        motion.release(1)
        motion.light.press = false
        held = false
      }
    }
    const dt = idle ? 1 / 60 : 0.016
    const leaning = stepCursor(cursor, dt, trace.reduced)
    const moving = motion.step(dt, width, trace.reduced)
    idle = !(leaning || moving)
    frames.push(draw())
  }
  return frames
}

function list(value: Uniform | undefined): number[] {
  return typeof value === 'number' ? [value] : [...(value ?? [])]
}

/**
 * How far ours is from theirs over a whole trace: the largest difference in each uniform, and the
 * box of the picture of the surroundings on the last frame, ours and theirs (when it changes).
 */
function deviations(trace: Trace): { worst: Record<string, number>; around: [number[], number[] | undefined] } {
  const ours = replay(trace)
  const worst: Record<string, number> = {}
  for (const [i, frame] of trace.frames.entries()) {
    for (const [j, uniform] of trace.names.entries()) {
      const mine = list(ours[i]?.[uniform])
      const theirs = frame[j] ?? []
      const lengths = mine.length === theirs.length ? 0 : Infinity
      const most = Math.max(lengths, ...theirs.map((value, k) => Math.abs((mine[k] ?? Number.NaN) - value)))
      worst[uniform] = Math.max(worst[uniform] ?? 0, most)
    }
  }
  const last = trace.frames.length - 1
  const box = trace.names.indexOf('uAroundBox')
  return {
    worst,
    around: [
      list(ours[last]?.['uAroundBox']),
      box === -1 ? list(ours[last]?.['uAroundBox']) : trace.frames[last]?.[box],
    ],
  }
}

describe('interactive glass, frame by frame', () => {
  it.each(Object.keys(TRACES))("sends what Liquid Glass UI's engine sends on every frame: %s", (name) => {
    const { worst, around } = deviations(TRACES[name] as Trace)
    console.log(name, JSON.stringify(worst))
    // Theirs keeps its picture of the surroundings while anything on the page moves, and takes a
    // new one once all is still; ours takes it on every frame. The box of that picture (uAroundBox)
    // lags theirs by a canvas step (3 design units, 2 px) while the glass swells, and is the same
    // once it rests.
    const { uAroundBox: box = 0, ...rest } = worst
    expect(box).toBeLessThanOrEqual(3)
    expect(around[0]).toEqual(around[1])
    expect(Object.entries(rest).filter(([, deviation]) => !(deviation < 1e-4))).toEqual([])
  })
})

describe('stepSpring', () => {
  it('comes to rest exactly on its target, and says so', () => {
    const s = { x: 0, v: 0 }
    let frames = 0
    while (stepSpring(s, 1, { omega: 16, zeta: 0.6 }, 1 / 60)) frames++
    expect(s).toEqual({ x: 1, v: 0 })
    expect(frames).toBeGreaterThan(10)
    expect(frames).toBeLessThan(120)
  })
})

describe('Motion', () => {
  it('rests with no scale on the host, and swells under a hover', () => {
    const motion = new Motion()
    expect(scaleOf(motion)).toBe('')
    motion.hovered = true
    for (let i = 0; i < 300; i++) motion.step(1 / 60, 240, false)
    expect(scaleOf(motion)).toBe('1.0400')
    motion.hovered = false
    let frames = 0
    while (motion.step(1 / 60, 240, false)) frames++
    expect(scaleOf(motion)).toBe('')
    expect(frames).toBeLessThan(300)
  })

  it('grows by 6 px each side at most', () => {
    const motion = new Motion()
    motion.pressed = true
    for (let i = 0; i < 300; i++) motion.step(1 / 60, 400, false)
    expect(Number(scaleOf(motion))).toBeCloseTo(1.03, 6)
  })

  it('under reduced motion does not swell or flash, and the light under a press comes on at once', () => {
    const motion = new Motion()
    motion.hovered = true
    motion.pressed = true
    motion.flashAt(0, 0, { halfWidth: 120, halfHeight: 40, width: 240, height: 80 }, 1)
    motion.lightAt(0, 0)
    motion.step(1 / 60, 240, true)
    expect(scaleOf(motion)).toBe('')
    expect(motion.flash.glow.x).toBe(0)
    expect(motion.light.glow.x).toBe(1)
    expect(motion.step(1 / 60, 240, true)).toBe(false)
  })
})
