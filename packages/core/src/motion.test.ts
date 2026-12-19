import { describe, expect, it } from 'vite-plus/test'

import { FrameLoop, type Ticker } from './frames.ts'
import { lookUniforms, type Rgb, type Uniform } from './look.ts'
import { HOVER_GROW, Motion, stepSpring } from './motion.ts'
import { NOBODY } from './pulse.ts'
import { framePose, scaleOf } from './pose.ts'
import traces from './traces.json' with { type: 'json' }

// Liquid Glass UI's button glass (bilalgursen/liquid-glass at ce60ac1), hovered and pressed 30 px
// right of its centre and 10 above it (`small`: 20 right, 5 above) on Playwright's clock, one 16 ms
// frame at a time: every uniform that changed, frame by frame (tools/reference/trace.mjs and
// fixture.mjs). A 240 × 80 pill on a white page: `hover-press`, `double` (two presses that add up)
// and `reduced` (reduced motion); 88 × 40 (`blend`: between the light of small glass and of wide)
// and 56 × 40 (`small`); 200 × 120 with 24 px corners on a dark page (`corners-dark`).
type Trace = {
  glass: { x: number; y: number; width: number; height: number; radius: number }
  surface: number[]
  pointer: { x: number; y: number }
  reduced: boolean
  /** A pulse: the seconds it holds the glass swollen, and the host's CSS scale and --glass-bend (two numbers, or none) on each frame. */
  hold?: number
  host?: number[][]
  events: (number | string)[][]
  names: string[]
  frames: number[][][]
}

const TRACES: Record<string, Trace> = traces

/**
 * Plays the trace's pointer through the frame loop and the model, frame by frame, as a glass of
 * ours does (backdrop.ts) less the page: the loop steps the cursor light, the glass steps, and its
 * pose is read. Where the loop asks for no frame, nothing is drawn and what was drawn last stands,
 * as on theirs.
 */
function replay(trace: Trace): { uniforms: Record<string, Uniform>[]; host: number[][] } {
  const pending: ((now: number) => void)[] = []
  const loop = new FrameLoop(
    {
      requestAnimationFrame: (callback) => pending.push(callback),
    },
    () => trace.reduced,
  )
  const motion = new Motion()
  const { width, height, radius } = trace.glass
  const surface: Rgb = [trace.surface[0] ?? 1, trace.surface[1] ?? 1, trace.surface[2] ?? 1]
  const cx = trace.glass.x + width / 2
  const cy = trace.glass.y + height / 2
  const dx = trace.pointer.x - cx
  const dy = trace.pointer.y - cy
  let held = false
  let drawn: Record<string, Uniform> = {}
  /** Draws the glass as it is now; true when the light under a press has just come on. */
  const draw = (): boolean => {
    const { cursor } = loop
    const { pose, relit } = framePose(
      motion,
      { width, height, surface },
      { dx: cursor.x - cx, dy: cursor.y - cy, mix: cursor.mix },
      held ? { dx, dy } : null,
    )
    drawn = lookUniforms({ width, height, dpr: 1, radius, surface, pose })
    return relit
  }
  draw()
  const tick: Ticker = (dt) => {
    const moving = motion.step(dt, width, trace.reduced)
    return draw() || moving
  }
  loop.lean(tick)
  const frames = [drawn]
  /** What the host carries on a frame (backdrop.ts) as --glass-bend: two numbers, or none. */
  const hostOf = (): number[] =>
    motion.pulse
      .bendOf(width, height, motion.growX.x, motion.growY.x, HOVER_GROW)
      .split(' ')
      .filter(Boolean)
      .map(Number)
  const host = [hostOf()]
  for (let i = 1; i < trace.frames.length; i++) {
    for (const [at, kind] of trace.events) {
      if (at !== i) continue
      if (kind === 'move') {
        loop.cursor.x = trace.pointer.x
        loop.cursor.y = trace.pointer.y
        loop.cursor.active = true
        loop.moved()
        motion.hovered = true
      } else if (kind === 'pulse') {
        // The glass answers once (Glass.pulse): swollen for `hold` seconds, and lit at its centre.
        motion.pulse.start(trace.hold ?? 0, motion.hovered, motion.growX, motion.growY)
        motion.flashAt(0, 0, { halfWidth: 0, halfHeight: 0, width, height }, NOBODY)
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
      loop.request(tick)
    }
    pending.shift()?.(1000 + 16 * i)
    frames.push(drawn)
    host.push(hostOf())
  }
  return { uniforms: frames, host }
}

function list(value: Uniform | undefined): number[] {
  return typeof value === 'number' ? [value] : [...(value ?? [])]
}

/**
 * How far ours is from theirs over a whole trace: the largest difference in each uniform, and the
 * box of the picture of the surroundings on the last frame, ours and theirs (when it changes).
 */
function deviations(trace: Trace): { worst: Record<string, number>; around: [number[], number[] | undefined] } {
  const ours = replay(trace).uniforms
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
    // new one once all is still; ours takes it on every frame. While the glass swells past the room
    // its canvas keeps, the box of that picture (uAroundBox) is the canvas's size a few frames ago in
    // theirs (up to 8 px wider or taller in these traces, 10 under a pulse's swell), and the same in
    // both once it rests.
    const { uAroundBox: box = 0, ...rest } = worst
    expect(box).toBeLessThanOrEqual(10)
    expect(around[0]).toEqual(around[1])
    expect(Object.entries(rest).filter(([, deviation]) => !(deviation < 1e-4))).toEqual([])
  })
})

/** The bends of a pulse trace, to the digits they are written with. */
function bendsOf(bends: number[][]): string[][] {
  return bends.map((bend) => bend.map((v) => v.toFixed(4)))
}

describe('a pulse, frame by frame', () => {
  it.each(Object.keys(TRACES).filter((name) => name.startsWith('pulse')))(
    "bends the content as Liquid Glass UI's GlassLayer does on every frame: %s",
    (name) => {
      const trace = TRACES[name] as Trace & { host: number[][] }
      // `--glass-bend` on each frame: two numbers, or none.
      expect(bendsOf(replay(trace).host)).toEqual(bendsOf(trace.host))
      // The pulse reached the glass at all: the bend came and went, and the flash lit the centre.
      expect(trace.host.some((bend) => bend.length === 2)).toBe(true)
      expect(trace.names).toContain('uGlow')
    },
  )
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
