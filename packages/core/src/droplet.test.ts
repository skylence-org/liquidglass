import { describe, expect, it } from 'vite-plus/test'

import { DROPLET, Droplet, dropletShape } from './droplet.ts'
import { lookUniforms } from './look.ts'
import { Motion } from './motion.ts'
import { PULSE } from './pulse.ts'
import { bodyOf, framePose, poseOf } from './pose.ts'

// An action button md wide: 40 px tall, 200 px wide with the room of its droplet. The numbers are worked out
// by hand from Liquid Glass UI's GlassLayer (ce60ac1): the droplet is as tall as the button, the body pulls
// back h * 1.25 of the way out, the bridge is 0.34 h, open while the droplet is between 0.15 and 0.8 out.
const BOX = { width: 200, height: 40 }
const AT_REST = { k: 1, grow: 0, growX: 0, growY: 0 }
const STILL = [1, 1] as const

describe('the shape of a droplet', () => {
  it('is nothing while it is merged', () => {
    const shape = dropletShape({ t: 0, closing: 1 }, BOX, AT_REST, STILL)
    expect(shape.drop).toBeUndefined()
    expect(shape.pull).toBe(0)
    expect(shape.bodyX).toBeCloseTo(0, 9)
    expect(shape.reach).toBe(0)
  })

  it('apart: the body is pulled back by 1.25 of its height, and the droplet sits at its far end', () => {
    const shape = dropletShape({ t: 1, closing: 0 }, BOX, AT_REST, STILL)
    expect(DROPLET.gap).toBe(0.25)
    expect(shape.pull).toBe(50)
    expect(shape.bodyX).toBe(-25)
    expect(shape.drop).toEqual({ x: 80, r: 20, k: 0 })
    expect(shape.reach).toBe(100)
  })

  it('half way out: the bridge is open, 0.34 of the height', () => {
    const shape = dropletShape({ t: 0.5, closing: 0 }, BOX, AT_REST, STILL)
    expect(shape.pull).toBe(25)
    expect(shape.bodyX).toBe(-12.5)
    expect(shape.drop?.x).toBe(80)
    expect(shape.drop?.k).toBeCloseTo(13.6, 9)
  })

  it('on its way in the bridge only fills the dip between the droplet and the end of the body', () => {
    const shape = dropletShape({ t: 0.5, closing: 1 }, BOX, AT_REST, STILL)
    // dip = hypot(20, 12.5) - 20; four times that, where it is less than the bridge would be.
    const dip = Math.hypot(20, 12.5) - 20
    expect(shape.drop?.k).toBeCloseTo(Math.min(13.6, 4 * dip), 9)
    const slim = dropletShape({ t: 0.2, closing: 1 }, BOX, AT_REST, STILL)
    expect(slim.drop?.k).toBeLessThan(0.34 * 40)
  })

  it('swollen by a hover: the droplet and the body swell with it, and the canvas keeps the room', () => {
    // growX 1 and growY 0.5 of the hover swell (0.08 of the height: 3.2 px).
    const swell = { k: 1, grow: 3.2, growX: 1, growY: 0.5 }
    const shape = dropletShape({ t: 1, closing: 0 }, BOX, swell, STILL)
    expect(shape.drop?.r).toBeCloseTo(21.6, 9)
    expect(shape.drop?.x).toBeCloseTo(81.6, 9)
    expect(shape.reach).toBeCloseTo(103.2, 9)
  })

  it('under a pull the droplet and the body stretch with the glass', () => {
    const shape = dropletShape({ t: 1, closing: 0 }, BOX, AT_REST, [1.2, 0.9])
    expect(shape.bodyX).toBeCloseTo(-30, 9)
    expect(shape.drop?.x).toBeCloseTo(96, 9)
    expect(shape.drop?.r).toBeCloseTo(18, 9)
  })

  it('where the two are one shape, discs fill the neck and do not reach its outline', () => {
    // 0.6 out: the centres are 30 px apart, the bridge is 13.6, and half way between them the neck is at its
    // narrowest, sqrt((20 + 13.6 / 4)² - 15²) from the middle.
    const fill = dropletShape({ t: 0.6, closing: 0 }, BOX, AT_REST, STILL).drop?.fill
    const half = Math.sqrt(23.4 ** 2 - 15 ** 2)
    // Each disc's radius and softness add up to that, and its centre lies between the two.
    expect(fill?.map((disc) => (disc.r + disc.k).toFixed(9))).toEqual(Array.from({ length: 4 }, () => half.toFixed(9)))
    expect(fill?.map((disc) => Math.abs(disc.x - 65) < 15)).toEqual([true, true, true, true])
  })

  it('there are none while the two are apart', () => {
    expect(dropletShape({ t: 1, closing: 0 }, BOX, AT_REST, STILL).drop?.fill).toBeUndefined()
  })
})

describe('the body of glass with a droplet', () => {
  it('ends where the droplet begins: its half width is the pulled back one, and its centre moves with it', () => {
    const body = bodyOf(new Motion(), 200, 40, [1, 1], { t: 1, closing: 0 })
    expect(body.half).toEqual([75, 20])
    expect(body.bodyX).toBe(-25)
    expect(body.drop).toEqual({ x: 80, r: 20, k: 0 })
  })

  it('is the plain body with no droplet out', () => {
    const plain = bodyOf(new Motion(), 200, 40)
    const merged = bodyOf(new Motion(), 200, 40, [1, 1], { t: 0, closing: 1 })
    expect(merged).toEqual(plain)
    expect(plain.bodyX).toBe(0)
    expect(plain.drop).toBeUndefined()
  })

  it('keeps its canvas wide enough for a droplet that swells past the body', () => {
    const motion = new Motion()
    motion.press.x = 1
    motion.growX.x = 1
    motion.growY.x = 1
    // Pressed (k = 1.06, as wide a swell as a 200 px glass is given) and swollen by 3.2 px: the body reaches
    // 100 * 1.06 + 3.2 = 109.2 from its centre, the droplet 84.8 + 1.6 + 24.4 = 110.8, and the canvas keeps 2 px more.
    const body = bodyOf(motion, 200, 40, [1, 1], { t: 1, closing: 0 })
    expect(body.room.x).toBe(13)
    expect(bodyOf(motion, 200, 40).room.x).toBe(12)
  })
})
describe('the look of glass with a droplet', () => {
  const glass = { width: 200, height: 40, dpr: 1, radius: 9999, surface: [1, 1, 1] } as const
  const uniforms = (t: number) => {
    const body = bodyOf(new Motion(), 200, 40, [1, 1], { t, closing: 0 })
    return lookUniforms({ ...glass, pose: poseOf(new Motion(), body, [1, 1, 1], { dx: 0, dy: 0, mix: 0 }) })
  }

  it("gives the shader the droplet and the body's pulled back centre, in design units (1/120 of the height)", () => {
    const body = bodyOf(new Motion(), 200, 40, [1, 1], { t: 1, closing: 0 })
    const pose = poseOf(new Motion(), body, [1, 1, 1], { dx: 0, dy: 0, mix: 0 })
    const values = lookUniforms({ ...glass, pose })
    // 1 unit = 40 / 120 px: the body is 25 px (75 units) back, the droplet 80 px (240) out, 20 px (60) in radius.
    expect(values['uBodyX']).toBeCloseTo(-75, 6)
    expect(values['uDrop']).toEqual([240, 60, 0])
    expect(values['uHalf']).toEqual([225, 60])
  })

  it("gives the shader the neck's discs, and none once the two are apart", () => {
    expect(uniforms(0.35)['uDropCount']).toBe(4)
    expect(uniforms(0.35)['uDrops[3]']).toHaveLength(4)
    expect(uniforms(1)['uDropCount']).toBe(0)
  })

  it('gives it none while the droplet is merged', () => {
    const body = bodyOf(new Motion(), 200, 40, [1, 1], { t: 0, closing: 1 })
    const values = lookUniforms({ ...glass, pose: poseOf(new Motion(), body, [1, 1, 1], { dx: 0, dy: 0, mix: 0 }) })
    expect(values['uBodyX']).toBe(0)
    expect(values['uDrop']).toEqual([0, 0, 0])
  })
})

/** How many frames `frame` says yes to in a row (at most `most`). */
function framesWhile(frame: () => boolean, most = 600): number {
  let frames = 0
  while (frames < most && frame()) frames++
  return frames
}

describe('the droplet on its springs', () => {
  const still = false
  /** Plays `seconds` in 1/240 s steps (the springs are exact, so the step is only the resolution of the test). */
  function play(drop: Droplet, seconds: number, wants: boolean, motion = new Motion(), pressed = false): void {
    for (let i = 0; i < Math.round(seconds * 240); i++) drop.step(1 / 240, { wants, pressed }, still, motion)
  }

  it('rests merged, with the bridge closed', () => {
    const drop = new Droplet()
    expect(drop.dropped).toEqual({ t: 0, closing: 1 })
    expect(drop.step(1 / 60, { wants: false, pressed: false }, still, new Motion())).toBe(false)
  })

  it('splits off on a slow spring (5 rad/s, damping 0.72): 0.858 out after half a second, and the bridge opens', () => {
    const drop = new Droplet()
    play(drop, 0.5, true)
    // x(t) = 1 - e^(-zeta w t) (cos wd t + zeta w / wd sin wd t), worked out by hand.
    expect(drop.dropped.t).toBeCloseTo(0.858, 2)
    expect(drop.dropped.closing).toBe(0)
  })

  it('melts back in on a quick one (13 rad/s, damping 0.7): 0.106 out 0.2 s after it let go', () => {
    const drop = new Droplet()
    play(drop, 3, true)
    expect(drop.dropped.t).toBeCloseTo(1, 3)
    play(drop, 0.2, false)
    expect(drop.dropped.t).toBeCloseTo(0.106, 2)
    // The bridge closes in 1/12 s.
    expect(drop.dropped.closing).toBe(1)
  })

  it('swings a little past its place on the way out, and no further than it is let go', () => {
    const drop = new Droplet()
    let most = 0
    for (let i = 0; i < 360; i++) {
      drop.step(1 / 120, { wants: true, pressed: false }, still, new Motion())
      most = Math.max(most, drop.dropped.t)
    }
    expect(most).toBeGreaterThan(1)
    expect(most).toBeLessThan(1.06)
  })

  it('melts in under a press, whatever the button says, and comes out again when it lets go', () => {
    const drop = new Droplet()
    play(drop, 3, true)
    play(drop, 1, true, new Motion(), true)
    expect(drop.dropped.t).toBe(0)
    play(drop, 3, true, new Motion(), false)
    expect(drop.dropped.t).toBeCloseTo(1, 3)
  })

  it('is where it is meant to be at once under reduced motion', () => {
    const drop = new Droplet()
    expect(drop.step(1 / 60, { wants: true, pressed: false }, true, new Motion())).toBe(false)
    expect(drop.dropped).toEqual({ t: 1, closing: 0 })
    drop.step(1 / 60, { wants: false, pressed: false }, true, new Motion())
    expect(drop.dropped).toEqual({ t: 0, closing: 1 })
  })

  it('asks for more frames while it moves, and stops once it has settled', () => {
    const drop = new Droplet()
    const frames = framesWhile(() => drop.step(1 / 60, { wants: true, pressed: false }, still, new Motion()))
    expect(frames).toBeGreaterThan(30)
    expect(frames).toBeLessThan(600)
    expect(drop.dropped.t).toBe(1)
  })
})

describe('the nod: the glass swells once as the droplet splits off or melts in', () => {
  it('on a hover alone it swells for a moment, and lets go', () => {
    const motion = new Motion()
    motion.playNod()
    expect(motion.nod).toBe(PULSE.hold)
    let swelled = false
    for (let i = 0; i < 40; i++) {
      motion.step(1 / 60, 200, false)
      swelled ||= motion.growX.x > 0.05
    }
    expect(swelled).toBe(true)
    expect(motion.nod).toBe(0)
  })

  it('pushes the springs instead where the glass is hovered already', () => {
    const motion = new Motion()
    motion.hovered = true
    motion.playNod()
    expect(motion.nod).toBe(0)
    expect([motion.growX.v, motion.growY.v]).toEqual([PULSE.kick.x, PULSE.kick.y])
  })

  it('nods at once as the droplet splits off', () => {
    const drop = new Droplet()
    const motion = new Motion()
    drop.mode('merged', motion)
    drop.mode('apart', motion)
    expect(motion.nod).toBe(PULSE.hold)
  })

  it('waits for the droplet to be in before the nod of a merge: pushed while it is out, its end would stick out past the body', () => {
    const drop = new Droplet()
    const motion = new Motion()
    for (let i = 0; i < 360; i++) drop.step(1 / 120, { wants: true, pressed: false }, false, motion)
    drop.mode('apart', motion)
    motion.nod = 0
    drop.mode('merged', motion)
    expect(motion.nod).toBe(0)
    framesWhile(() => {
      drop.step(1 / 120, { wants: false, pressed: false }, false, motion)
      return motion.nod === 0
    }, 120)
    expect(drop.dropped.t).toBeLessThan(0.15)
    expect(motion.nod).toBe(PULSE.hold)
  })

  it('does not nod on a button that is off (theirs: `host.matches(":disabled")`)', () => {
    const drop = new Droplet()
    const motion = new Motion()
    drop.mode('merged', motion, true)
    drop.mode('apart', motion, true)
    expect(motion.nod).toBe(0)
  })

  it('does not nod for the mode the button begins with', () => {
    const drop = new Droplet()
    const motion = new Motion()
    drop.mode('apart', motion)
    expect(motion.nod).toBe(0)
  })
})

describe('the light of a press on glass with a droplet', () => {
  // The droplet out, the body is the host less the droplet's room: from -100 to 50 px of a 200 px host, centred at -25.
  // A press lights the body where it lands on it, measured from the body's own centre as theirs is, and not the droplet.
  const glass = { width: 200, height: 40, surface: [1, 1, 1] as const, dropped: { t: 1, closing: 0 } }
  const cursor = { dx: 0, dy: 0, mix: 0 }

  it("lights the body's far end, further from the host's centre than the body's half width", () => {
    expect(framePose(new Motion(), glass, cursor, { dx: -90, dy: 0 }).relit).toBe(true)
  })

  it('does not light the droplet, which lies past the end of the body', () => {
    expect(framePose(new Motion(), glass, cursor, { dx: 70, dy: 0 }).relit).toBe(false)
  })
})
