/*!
 * The drum of Liquid Glass UI's GlassCounter (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-counter.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * switch-shader.ts. Its look and timing are, by its own account, "Spinning counter" of Jakub
 * Antalik's Transitions.dev.
 */

/** The drums of a counter (counter.ts): their columns, built and turned frame by frame. Every number is theirs. */

export const REEL = {
  stepDur: 130,
  stagger: 90,
  ease: [0.35, -0.02, 0.43, 1] as const,
  sideScale: 0.7,
  sideOffset: 0.52,
  sideOpacity: 0.17,
  centerScale: 0.9,
  centerBlur: 0.042,
  anticDur: 100,
  anticScale: 0.94,
  anticLift: 0.125,
  landDur: 740,
  landPeak: 1.03,
}
/** The neighbours' blur in px at a font size: max(0.067em, 0.171em - 2.1px). */
export const sideBlur = (em: number): number => Math.max(0.067 * em, 0.171 * em - 2.1)

const STEP = (50 * Math.PI) / 180
const ENTER_MS = 120
const FADE_END = 1.8
const LAND_AT = 0.6
const ARRIVE_AT = 0.29
const CLEAR_MS = 200

export type Tokens = { offset: number; sideBlur: number; centerBlur: number; anticLift: number }
type Look = { angle: number; scale: number; back: number }
type Land = { scale: number; lift: number; opacity: number; arrive: number }
export type Column = {
  cells: HTMLElement[]
  digit: number
  pos: number
  from: number
  total: number
  dir: number
  start: number
  carried: boolean
  landAt?: number | undefined
  landFrom?: Look | undefined
  done: boolean
}

/** A cubic bezier's coordinate at `t`, its control points' coordinates `a`, `b`. */
const at = (a: number, b: number, t: number): number =>
  3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t

function bezier([x1, y1, x2, y2]: readonly [number, number, number, number]): (x: number) => number {
  return (x: number): number => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let lo = 0
    let hi = 1
    let t = x
    for (let i = 0; i < 20; i++) {
      if (at(x1, x2, t) < x) lo = t
      else hi = t
      t = (lo + hi) / 2
    }
    return at(y1, y2, t)
  }
}
const ease = bezier(REEL.ease)
function smooth(x: number): number {
  const v = Math.max(0, Math.min(1, x))
  return v * v * (3 - 2 * v)
}
/** A damped wave: starts at 1, crosses 0, swings below (the bounce), ends at 0. */
const wave = (s: number): number => (s >= 1 ? 0 : Math.exp(-3 * s) * Math.cos(3 * Math.PI * s) * (1 - s))
const WAVE_TROUGH = ((): number => {
  let low = 0
  for (let i = 1; i < 400; i++) low = Math.min(low, wave(i / 400))
  return -low
})()

const isDigit = (ch: string): boolean => ch >= '0' && ch <= '9'

function span(doc: Document, part: string, text: string): HTMLElement {
  const el = doc.createElement('span')
  el.dataset['reel'] = part
  el.textContent = text
  return el
}

export function buildColumns(el: HTMLElement, text: string): Column[] {
  const doc = el.ownerDocument
  el.replaceChildren()
  const cols: Column[] = []
  for (const ch of text) {
    if (!isDigit(ch)) {
      el.append(span(doc, 'sep', ch))
      continue
    }
    const col = span(doc, 'col', '')
    col.append(span(doc, 'sizer', '0'))
    const cells: HTMLElement[] = []
    for (let d = 0; d < 10; d++) {
      const cell = span(doc, 'digit', String(d))
      col.append(cell)
      cells.push(cell)
    }
    el.append(col)
    const digit = Number(ch)
    cols.push({ cells, digit, pos: digit, from: digit, total: 0, dir: 1, start: 0, carried: false, done: true })
  }
  return cols
}

export function rest(col: Column, digit: number): void {
  col.pos = digit
  for (const [d, cell] of col.cells.entries()) {
    cell.style.transform = 'none'
    cell.style.filter = 'none'
    cell.style.zIndex = ''
    cell.style.opacity = d === digit ? '1' : '0'
  }
}

function look(dist: number, middle: number): Look {
  const angle = Math.min(dist * STEP, Math.PI / 2)
  const face = (Math.cos(angle) - Math.cos(STEP)) / (1 - Math.cos(STEP))
  return {
    angle,
    scale: REEL.sideScale + (middle - REEL.sideScale) * face,
    back: dist <= 1 ? 1 + (REEL.sideOpacity - 1) * dist : REEL.sideOpacity * (1 - (dist - 1) / (FADE_END - 1)),
  }
}

function place(col: Column, pos: number, spread: number, middle: number, o: Tokens, land: Land | null): void {
  const radius = o.offset / Math.sin(STEP)
  for (const [d, cell] of col.cells.entries()) {
    let p = (((d - pos) % 10) + 10) % 10
    if (p > 5) p -= 10
    const dist = Math.abs(p)
    if (dist >= FADE_END) {
      cell.style.opacity = '0'
      continue
    }
    const l = look(dist, middle)
    // Upcoming digits sit above the middle, so the drum turns downward.
    let y = (p < 0 ? 1 : -1) * radius * Math.sin(l.angle)
    const blur = (o.centerBlur + (o.sideBlur - o.centerBlur) * Math.min(dist, 1)) * spread
    const away = Math.max(0, Math.min(1, (dist - 0.3) / 0.5))
    let opacity = l.back * (1 - (1 - spread) * away)
    let scale = l.scale
    let z = 100 - Math.round(dist * 10)
    if (land !== null && d === col.digit) {
      y = y * land.arrive + land.lift
      scale = land.scale
      opacity = land.opacity
      z = 200
    }
    cell.style.transform = `translateY(${y.toFixed(2)}px) scale(${scale.toFixed(4)})`
    cell.style.filter = blur > 0.01 ? `blur(${blur.toFixed(2)}px)` : 'none'
    cell.style.opacity = opacity.toFixed(3)
    cell.style.zIndex = String(z)
  }
}

/** The target pulling back, then the spring it lands on, `since` ms after it began to land. */
function landing(c: Column, since: number, left: number, middle: number, o: Tokens): { land: Land; spread: number } {
  c.landFrom ??= look(left, middle)
  const from = c.landFrom
  const arrive = 1 - smooth(since / (REEL.anticDur + REEL.landDur * ARRIVE_AT))
  if (since < REEL.anticDur) {
    const a = smooth(since / REEL.anticDur)
    const land = {
      scale: from.scale + (REEL.anticScale - from.scale) * a,
      lift: -o.anticLift * a,
      opacity: from.back + (1 - from.back) * a,
      arrive,
    }
    return { land, spread: -1 }
  }
  const sp = since - REEL.anticDur
  const sn = sp / REEL.landDur
  const w = wave(sn)
  const land = {
    scale: sn < 1 / 6 ? 1 + (REEL.anticScale - 1) * w : 1 - ((REEL.landPeak - 1) * w) / WAVE_TROUGH,
    lift: -o.anticLift * w,
    opacity: 1,
    arrive,
  }
  return { land, spread: 1 - Math.min(1, sp / CLEAR_MS) }
}

/** One frame of one column at `t`. True while it still goes. */
export function step(c: Column, t: number, o: Tokens): boolean {
  if (c.done) return false
  const local = t - c.start
  if (local <= 0) return true
  // Time per number is fixed, so a longer roll takes longer.
  const share = c.total > 0 ? local / (c.total * REEL.stepDur) : 1
  const left = c.total * (1 - (c.carried ? Math.min(1, share) : ease(share)))
  const pos = c.from + c.dir * (c.total - left)
  c.pos = pos
  const enter = c.carried ? 1 : Math.min(1, local / ENTER_MS)
  if (c.landAt === undefined && left < LAND_AT) c.landAt = t
  const since = c.landAt === undefined ? -1 : t - c.landAt
  if (since >= REEL.anticDur + REEL.landDur) {
    rest(c, c.digit)
    c.done = true
    return false
  }
  const middle = 1 + (REEL.centerScale - 1) * enter
  let spread = enter
  let land: Land | null = null
  if (since >= 0) {
    const landed = landing(c, since, left, middle, o)
    land = landed.land
    if (landed.spread >= 0) spread = landed.spread
  }
  place(c, pos, spread, middle, o, land)
  return true
}

/** Starts column `i` of `count`: where its drum was (aligned from the right), mid-turn if it was turning. */
export function start(
  c: Column,
  i: number,
  count: number,
  before: Column[],
  oldDigits: string,
  dir: number,
  now: number,
  o: Tokens,
): void {
  const fromEnd = count - 1 - i
  const was = before[before.length - 1 - fromEnd]
  c.carried = was !== undefined && !was.done
  // Still on its way to the same digit (another column changed): it goes on exactly as it was.
  if (was !== undefined && c.carried && was.digit === c.digit && was.start <= now) {
    Object.assign(c, {
      from: was.from,
      total: was.total,
      dir: was.dir,
      start: was.start,
      carried: was.carried,
      landAt: was.landAt,
      landFrom: was.landFrom,
      done: false,
    })
    step(c, now, o)
    return
  }
  c.from =
    was !== undefined && c.carried ? ((was.pos % 10) + 10) % 10 : Number(oldDigits[oldDigits.length - 1 - fromEnd] ?? 0)
  c.dir = dir
  c.total = ((((c.digit - c.from) * dir) % 10) + 10) % 10
  // A drum caught a hair past its digit goes back to it, not all the way round.
  if (c.carried && c.total > 9.5) {
    c.dir = -dir
    c.total = 10 - c.total
  }
  c.start = c.carried ? now : now + i * REEL.stagger
  c.done = !c.carried && c.from === c.digit
  if (c.done) rest(c, c.digit)
  else if (c.carried) step(c, now + 0.01, o)
  else rest(c, c.from)
}
