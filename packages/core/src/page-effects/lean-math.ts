/*!
 * Ported from Liquid Glass UI's glass-gather.ts (github.com/bilalgursen/liquid-glass, ce60ac1), itself
 * ported from GlimmScope, the page effect of glimm (glimm.dev, Noman Ijaz). MIT License, Copyright (c)
 * 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/**
 * The numbers and curves of the page lean (lean.ts), Liquid Glass UI's (glass-gather.ts): what
 * each frame of a gather is, how far from the point a lean shows, and the field it is drawn in.
 */

/**
 * The lean and the ripple. `span` is the length the field is measured by, in CSS px: the lean is
 * strongest 0.45 × span from the point and the field ends `reach` × span from it, where the page is
 * no longer moved. `in` is how long a gather leans in, `release` how long it takes to let go, `run`
 * how long the crest takes to reach the end of the field, `ramp` and `ringIn` how the crest comes
 * in (all ms). `peek` is where the crest starts, as a share of the reach, and `tight` how narrow it
 * is (its half-width is half the reach over the root of it). `pull` is the share of its distance
 * from the point a place is read further out by, at the point itself, and `falloff` the share of
 * the span over which that fades to 1/e; `haze` is the blur of the ring around the point, `crest`
 * and `trough` how far the ripple pushes the page on and pulls it back, `wake` the blur behind the
 * crest and `split` how far apart the colours are read at it (all CSS px on a span of 600 or more,
 * less on a shorter one). Read as each lean begins (the times on every frame).
 */
export const GATHER = {
  span: 420,
  reach: 1.15,
  in: 360,
  release: 220,
  run: 1100,
  ramp: 140,
  ringIn: 120,
  peek: 0.08,
  tight: 28,
  pull: 0.16,
  falloff: 0.45,
  haze: 16,
  crest: 22,
  trough: 8,
  wake: 14,
  split: 2,
}

/** The furthest a lean goes: twice the gather's own. */
export const DEEPEST = 2

export const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value))

export const ease = (t: number): number => t * t * (3 - 2 * t)

/** Where the page is, one frame of it: how far in, how soft the ring around the point is, where the crest is (CSS px from the point) and how strong. */
export type Frame = { gather: number; haze: number; front: number; ring: number }

/** A lean's frames: where the page is `t` ms in (`from`: how far in the lean before had it; `reach`: where the field ends), null once it has ended. */
export type Drive = (t: number, from: number, reach: number) => Frame | null

/** A gather: the page leans in for GATHER.in, then lets go while one crest runs out of the point. */
export function gathering(): Drive {
  /** How far in the page was when it was let go. */
  let top = 1
  return (t, from, reach) => {
    if (t < GATHER.in) {
      const pull = t / GATHER.in
      top = from + (1 - from) * ease(pull) * pull
      return { gather: top, haze: top, front: 0, ring: 0 }
    }
    const since = t - GATHER.in
    const k = clamp(since / GATHER.run)
    if (k >= 1) return null
    const gather = top * Math.max(0, 1 - since / GATHER.release) ** 2
    const front = (GATHER.peek + (1 - GATHER.peek) * (1 - (1 - k) ** 2.4)) * reach
    const ring = (1 - k) ** 1.2 * ease(clamp(since / GATHER.ramp)) * ease(clamp(since / GATHER.ringIn))
    return { gather, haze: gather, front, ring }
  }
}

/** A fifth of a pixel: what moves the page by less than this is not drawn (`shown` in FRAGMENT). */
const SHOWS = 0.19

/**
 * How far from the point a lean can show at all (CSS px): 0 when it shows nowhere, `reach` when
 * that is not known to be less. Without a ripple a place `dist` from the point is moved by
 * `dist × a × e^(−dist / l)` and softened by `b × e^(−2 dist / l)` at most, and not softened within
 * 48 px of the point (`a`: the gather times its pull, `b`: the haze in px, `l`: the length the lean
 * fades over): past the distance where their sum is under a fifth of a pixel nothing shows.
 */
export function shownWithin(a: number, b: number, l: number, reach: number): number {
  const most = (dist: number): number => dist * a * Math.exp(-dist / l) + b * Math.exp((-2 * dist) / l)
  if ((a * l) / Math.E + b * Math.exp(-96 / l) < SHOWS) return 0
  if (most(reach) >= SHOWS) return reach
  let lo = Math.min(l, reach)
  if (most(lo) < SHOWS) return lo
  let hi = reach
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (most(mid) >= SHOWS) lo = mid
    else hi = mid
  }
  return hi
}

/** The field of a lean: the part of the viewport it can move (CSS px), the span it is measured by and where it ends. */
export type Field = { left: number; top: number; right: number; bottom: number; span: number; reach: number }

/** The field around `point`, within a viewport `width` × `height` and below `above`; null where it is too small to draw. */
export function fieldAt(
  point: { x: number; y: number },
  view: { width: number; height: number },
  span: number = GATHER.span,
  above = 0,
): Field | null {
  const measured = Math.max(120, span)
  const reach = measured * GATHER.reach
  const left = Math.max(0, Math.floor(point.x - reach))
  const top = Math.max(0, Math.ceil(above), Math.floor(point.y - reach))
  const right = Math.min(view.width, Math.ceil(point.x + reach))
  const bottom = Math.min(view.height, Math.ceil(point.y + reach))
  if (right - left < 8 || bottom - top < 8) return null
  return { left, top, right, bottom, span: measured, reach }
}

/** A part of the field's canvas, in its device px from its top left. */
export type Part = { x0: number; y0: number; x1: number; y1: number }

/** The part of a `width` × `height` canvas (`dpr` per CSS px) within `far` CSS px of `o` (and a px to spare). */
export function partWithin(o: { x: number; y: number }, far: number, dpr: number, width: number, height: number): Part {
  return {
    x0: Math.max(0, Math.floor((o.x - far - 1) * dpr)),
    x1: Math.min(width, Math.ceil((o.x + far + 1) * dpr)),
    y0: Math.max(0, Math.floor((o.y - far - 1) * dpr)),
    y1: Math.min(height, Math.ceil((o.y + far + 1) * dpr)),
  }
}
