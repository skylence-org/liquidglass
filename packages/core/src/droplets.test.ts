import { describe, expect, it } from 'vite-plus/test'

import { BUD, BudRow, MAX_DROPLETS, type Place } from './droplets.ts'

// Four droplets at the end of a 320 px wide, 48 px tall field: 48 px each, 8 px apart, from the end.
const WIDTH = 320
const HEIGHT = 48
const FOUR: Place[] = [3, 2, 1, 0].map((i) => ({ x: WIDTH / 2 - 24 - i * 56, y: 0, r: 24 }))

const row = (places: readonly Place[] = FOUR): BudRow => {
  const bud = new BudRow()
  bud.place(places, WIDTH)
  return bud
}

/** Plays 16 ms frames until `until` says stop (or `max` of them), returns the seconds played. */
function play(bud: BudRow, apart: boolean, until: (seconds: number) => boolean, max = 600): number {
  let seconds = 0
  for (let i = 0; i < max && !until(seconds); i++) {
    bud.step(0.016, apart)
    seconds += 0.016
  }
  return seconds
}

/** The seconds (to the frame) at which each droplet first shows itself out of the body. */
function startTimes(bud: BudRow, frame: number, frames: number): number[] {
  const start: number[] = []
  for (let i = 1; i <= frames; i++) {
    bud.step(frame, true)
    for (const [at, ride] of bud.shape(HEIGHT).rides.entries()) {
      if (ride.out > 0 && start[at] === undefined) start[at] = i * frame
    }
  }
  return start
}

/** The widest bridge any droplet opens over `frames` 16 ms frames. */
function widestBridge(bud: BudRow, frames: number): number {
  let widest = 0
  for (let i = 0; i < frames; i++) {
    bud.step(0.016, true)
    widest = Math.max(widest, ...bud.shape(HEIGHT).drops.map((d) => d.k))
  }
  return widest
}

/** The farthest any droplet gets along its way over `frames` 16 ms frames. */
function furthestOut(bud: BudRow, frames: number): number {
  let furthest = 0
  for (let i = 0; i < frames; i++) {
    bud.step(0.016, true)
    furthest = Math.max(furthest, ...bud.shape(HEIGHT).rides.map((r) => r.out))
  }
  return furthest
}

describe('a row of droplets', () => {
  it('lies in the body, with nothing drawn, before it is let out', () => {
    const bud = row()
    expect(bud.step(0.016, false)).toBe(false)
    const shape = bud.shape(HEIGHT)
    expect(shape.pull).toBe(0)
    expect(shape.drops).toEqual([])
    expect(shape.rides.map((r) => r.out)).toEqual([0, 0, 0, 0])
  })

  it('keeps four droplets at most, the one nearest the body first', () => {
    const bud = row([...FOUR, { x: -400, y: 0, r: 24 }, { x: 10, y: 0, r: 24 }])
    expect(bud.count).toBe(MAX_DROPLETS)
    expect(bud.shape(HEIGHT).rides).toHaveLength(MAX_DROPLETS)
  })

  it('pulls the body back first: the first droplet shows only after BUD.wait', () => {
    const bud = row()
    const [first] = startTimes(bud, 0.001, 250)
    // The first droplet's spring starts on the frame its wait is over.
    expect(first).toBeGreaterThanOrEqual(BUD.wait)
    expect(first).toBeLessThan(BUD.wait + 0.005)
    expect(bud.shape(HEIGHT).pull).toBeGreaterThan(0)
  })

  it('lets the others out together, BUD.lead after the first and BUD.stagger apart', () => {
    const [a = 0, b = 0, c = 0, d = 0] = startTimes(row(), 0.001, 250)
    expect(a).toBeCloseTo(BUD.wait, 2)
    expect(b - a).toBeCloseTo(BUD.lead, 2)
    expect(c - b).toBeCloseTo(BUD.stagger, 2)
    expect(d - c).toBeCloseTo(BUD.stagger, 2)
  })

  it('comes out small and grows into its place, each droplet a little later than the one before', () => {
    const bud = row()
    play(bud, true, (s) => s > BUD.wait + 0.1)
    const early = bud.shape(HEIGHT).rides
    expect(early[0]?.size).toBeGreaterThan(BUD.seed)
    expect(early[0]?.size).toBeLessThan(1)
    expect(early[3]?.size).toBeLessThan(1)
    play(bud, true, () => false, 200)
    const out = bud.shape(HEIGHT)
    expect(out.rides.map((r) => r.size)).toEqual([1, 1, 1, 1])
    expect(out.rides.map((r) => r.dx)).toEqual([0, 0, 0, 0])
    expect(out.rides.map((r) => r.out)).toEqual([1, 1, 1, 1])
  })

  it('ends with the body pulled back to the first droplet, the bridges let go', () => {
    const bud = row()
    play(bud, true, () => false, 400)
    const shape = bud.shape(HEIGHT)
    // The body ends as far before the first droplet as the droplets are from each other (8 px).
    expect(shape.pull).toBeCloseTo(WIDTH / 2 - (FOUR[0]!.x - 24 - 8), 5)
    expect(shape.drops).toHaveLength(4)
    for (const drop of shape.drops) expect(drop.k).toBe(0)
    expect(shape.drops.map((d) => d.x)).toEqual(FOUR.map((p) => p.x))
  })

  it('opens a bridge as a droplet leaves, no wider than BUD.softness of the height', () => {
    const widest = widestBridge(row(), 120)
    expect(widest).toBeGreaterThan(0)
    expect(widest).toBeLessThanOrEqual(HEIGHT * BUD.softness)
  })

  it('swings a little past its place, never more than BUD.overshoot of the way', () => {
    expect(furthestOut(row(), 200)).toBeLessThanOrEqual(1)
    const bare = row()
    bare.rest(true)
    // The room kept for the swing past the furthest droplet's place.
    const span = FOUR[3]!.x - (WIDTH / 2 - bare.shape(HEIGHT).pull)
    expect(bare.shape(HEIGHT).swing).toBe(Math.ceil(span * BUD.overshoot) + 2)
  })

  it('goes back in as one quick motion, and is at rest again', () => {
    const bud = row()
    play(bud, true, () => false, 400)
    const seconds = play(bud, false, () => bud.shape(HEIGHT).pull === 0)
    expect(seconds).toBeLessThan(0.8)
    const shape = bud.shape(HEIGHT)
    expect(shape.pull).toBe(0)
    expect(shape.drops).toEqual([])
  })

  it('lets a droplet go of its bridge sooner on its way in', () => {
    const out = row()
    play(out, true, () => false, 400)
    // Held mid-way: a droplet half out, the bridge of one going out and of one going in.
    const going = row()
    const coming = row()
    play(going, true, (s) => s > 0.35)
    play(coming, true, () => false, 400)
    play(coming, false, (s) => s > 0.03)
    const a = going.shape(HEIGHT).drops[0]
    const b = coming.shape(HEIGHT).drops[0]
    expect(a?.k).toBeGreaterThan(0)
    expect(b?.k).toBeLessThanOrEqual(a!.k)
  })

  it('rests at once, out or together (reduced motion)', () => {
    const bud = row()
    bud.rest(true)
    expect(bud.shape(HEIGHT).drops).toHaveLength(4)
    expect(bud.shape(HEIGHT).drops.every((d) => d.k === 0)).toBe(true)
    bud.rest(false)
    expect(bud.shape(HEIGHT).drops).toEqual([])
    expect(bud.shape(HEIGHT).pull).toBe(0)
  })

  it('has no pull with one droplet, which is only a droplet', () => {
    const bud = row([FOUR[0]!])
    bud.rest(true)
    expect(bud.shape(HEIGHT).pull).toBe(0)
  })
})

describe('BudRow after rest', () => {
  it('keeps droplets that rested out where they are when motion comes back', () => {
    const bud = row()
    // Reduced motion: the row rests out at once, then the page lets motion back while the host stays apart.
    bud.rest(true)
    for (let i = 0; i < 10; i++) bud.step(0.016, true)
    for (const ride of bud.shape(HEIGHT).rides) expect(ride.out).toBeGreaterThan(0.99)
  })
})
