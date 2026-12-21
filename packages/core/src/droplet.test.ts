import { describe, expect, it } from 'vite-plus/test'

import { DROPLET, dropletShape } from './droplet.ts'
import { lookUniforms } from './look.ts'
import { Motion } from './motion.ts'
import { bodyOf, poseOf } from './pose.ts'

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

  it("gives the shader the droplet and the body's pulled back centre, in design units (1/120 of the height)", () => {
    const body = bodyOf(new Motion(), 200, 40, [1, 1], { t: 1, closing: 0 })
    const pose = poseOf(new Motion(), body, [1, 1, 1], { dx: 0, dy: 0, mix: 0 })
    const values = lookUniforms({ ...glass, pose })
    // 1 unit = 40 / 120 px: the body is 25 px (75 units) back, the droplet 80 px (240) out, 20 px (60) in radius.
    expect(values['uBodyX']).toBeCloseTo(-75, 6)
    expect(values['uDrop']).toEqual([240, 60, 0])
    expect(values['uHalf']).toEqual([225, 60])
  })

  it('gives it none while the droplet is merged', () => {
    const body = bodyOf(new Motion(), 200, 40, [1, 1], { t: 0, closing: 1 })
    const values = lookUniforms({ ...glass, pose: poseOf(new Motion(), body, [1, 1, 1], { dx: 0, dy: 0, mix: 0 }) })
    expect(values['uBodyX']).toBe(0)
    expect(values['uDrop']).toEqual([0, 0, 0])
  })
})
