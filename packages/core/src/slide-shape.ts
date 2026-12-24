/*!
 * The look of Liquid Glass UI's GlassSlideToConfirm on one frame (github.com/bilalgursen/liquid-glass,
 * ce60ac1: glass-slide-to-confirm.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full
 * notice in switch-shader.ts. Every number is theirs.
 */

/**
 * What the springs of a slide to confirm (slide-motion.ts) look like on one frame: where the thumb
 * sits and how it is squashed or stretched, how the track and the fill draw their outlines (a bell
 * around the held thumb, a bridge between the fill's tail and the thumb), what shows and what fades.
 * Plain arithmetic, no DOM: slide.ts writes the result.
 */

import { clamp, lerp, smooth } from './motion.ts'
import type { Geometry, Slide, SlideInput } from './slide-motion.ts'

/** Speed stretches the thumb along its travel, like a drop: up to +20 % wide, -12 % tall. */
const STRETCH_W = 0.2
const STRETCH_H = 0.12
/** The bridge between the tail and the thumb pinches in by this share of their distance, up to this share of the thumb's radius. */
const NECK_SLOPE = 0.2
const NECK_PINCH = 0.74
/** The track swells around the held thumb like a membrane: a bell this share of the track's height tall, this many thumb radii wide, growing by up to this share with the thumb's speed, on an underdamped spring. */
const BULGE = 0.043
const BULGE_REACH = 1.35
const BULGE_SPEED = 0.8
/** A thumb that lands past the end takes the track's end with it, by this share of its way, but neither end ever reaches further out than `OVERFLOW` px. */
const RUBBER_TRACK = 0.78
export const OVERFLOW = 16
/** Pushed against the start the thumb leans into the wall: the wall gives this share of its way (up to the thumb's inset). */
const WALL_GIVE = 0.75
/** Landing against the start the thumb squashes instead of passing the wall. */
const SQUASH_RATE = 1.15
const SQUASH = 0.2
const SQUASH_TALL = 0.6
/** The fill swells with the track, by this share of the track's bell. */
const FILL_BULGE = 0.8
/** Reaching this far (px) out from under the thumb, the fill is fully shown. */
const FILL_SHOWN = 6
/** As the check appears the thumb swells and settles, as a button does under the pointer. */
const POP = 0.12

/** The thumb squashed against the start, and how far the finger leans it in. */
function squashOf(s: Slide, g: Geometry, input: SlideInput): { squash: number; at: number } {
  // Landing against the start the thumb squashes into the wall; a finger only leans it in.
  const push = input === 'drag' ? 0 : Math.max(0, -s.x.x)
  const squash = Math.min(SQUASH, (SQUASH_RATE * push) / g.d)
  // Where the thumb sits: past the start it leans in only as far as its squashed edge stays inside the track.
  return { squash, at: Math.max(s.x.x, -(g.pad + (g.d / 2) * squash)) }
}

/** What one frame looks like, ready to write: every length in CSS px, every share 0 to 1. */
export type Frame = {
  /** The thumb's place, and how it is stretched (x, y). */
  shown: number
  stretch: readonly [number, number]
  /** The track's left offset and right overflow, and where the label and its copy sit. */
  trackLeft: number
  trackRight: number
  fillAt: number
  fillWidth: number
  /** The width of the fill's box: up to the end of the thumb's travel, so that a drag, which only moves the outline in it, lays nothing out. */
  fillBox: number
  /** The fill's outline: a path in its box, or null for a pill `fillWidth` wide. */
  fillPath: string | null
  /** How far the fill shows (0 hidden to 1). */
  veil: number
  /** The track's bed: a path in the track's box, or null at rest. */
  bedPath: string | null
  labelShift: number
  copyShift: number
  fade: number
  status: number
  /** The marks: the spinner, the disc dissolved, chevron to check, check in place of a custom icon (all 0 to 1). */
  spin: number
  dissolve: number
  morph: number
  swap: number
  progress: number
}

const fixed = (v: number, n = 2): string => v.toFixed(n)

/** The bell the fill's and the track's long edges rise in. */
const bell = (lift: number, centre: number, reach: number) => (at: number) =>
  lift * Math.exp(-(((at - centre) / reach) ** 2))

/** The outline of a pill with a bell on its long edges, from `r` to `end` (the pill of the track and of the fill's tail). */
function pillPath(
  top: number,
  h: number,
  from: number,
  to: number,
  rise: (at: number) => number,
  steps: number,
): { upper: string; lower: string } {
  let upper = ''
  let lower = ''
  for (let i = 0; i <= steps; i++) {
    const at = from + ((to - from) * i) / steps
    const up = rise(at)
    upper += `L${fixed(at, 1)} ${fixed(top - up)}`
    lower = `L${fixed(at, 1)} ${fixed(top + h + up)}${lower}`
  }
  return { upper, lower }
}

/** The fill's outline: the tail's pill and the thumb's disc, joined by a bridge that thins as they pull apart. */
function fillOutline(g: Geometry, tailAt: number, headAt: number, lift: number, reach: number): string | null {
  const gap = headAt - tailAt
  if (gap <= 0.5 && lift <= 0.02) return null
  const r = g.d / 2
  const a = tailAt + r
  const b = headAt + r
  const rise = bell(lift, b, reach)
  const steps = Math.max(1, Math.round((a - r) / 6))
  const { upper, lower } = pillPath(g.rim, g.d, r, a, rise, steps)
  let end = a
  let over = ''
  let under = ''
  if (gap > 0.5) {
    const waist = Math.min(NECK_SLOPE * gap, NECK_PINCH * r)
    const mid = fixed(a + gap / 2, 1)
    const top = fixed(g.rim + waist)
    const low = fixed(g.rim + g.d - waist)
    over = `C${mid} ${top} ${mid} ${top} ${fixed(b, 1)} ${fixed(g.rim - rise(b))}`
    under = `C${mid} ${low} ${mid} ${low} ${fixed(a, 1)} ${fixed(g.rim + g.d + rise(a))}`
    end = b
  }
  const first = rise(r)
  const last = rise(end)
  const cap = (by: number): string => `A${r} ${fixed(r + by)} 0 0 1 `
  return `path('M${r} ${fixed(g.rim - first)}${upper}${over}${cap(last)}${fixed(end, 1)} ${fixed(g.rim + g.d + last)}${under}${lower}${cap(first)}${r} ${fixed(g.rim - first)}Z')`
}

/** The track's outline: a pill whose long edges rise in a bell around the thumb. */
function bedOutline(g: Geometry, width: number, centre: number, amp: number, reach: number): string | null {
  if (amp <= 0.02 || width - g.height <= 1) return null
  const R = g.height / 2
  const rise = bell(amp, centre, reach)
  const steps = Math.max(2, Math.round((width - g.height) / 6))
  const { upper, lower } = pillPath(g.margin, g.height, R, width - R, rise, steps)
  const start = rise(R)
  const end = rise(width - R)
  const cap = (by: number): string => `A${R} ${fixed(R + by)} 0 0 1 `
  return `path('M${R} ${fixed(g.margin - start)}${upper}${cap(end)}${fixed(width - R, 1)} ${fixed(g.margin + g.height + end)}${lower}${cap(start)}${R} ${fixed(g.margin - start)}Z')`
}

/** What the springs look like on this frame. `fillOn`: the fill is drawn. */
export function frameOf(s: Slide, g: Geometry, input: SlideInput, lensOn: boolean, fillOn: boolean): Frame {
  const p = clamp(s.x.x / g.travel)
  const c = clamp(s.collapse.x)
  const off = c * g.travel
  const r = g.d / 2
  const { squash, at } = squashOf(s, g, input)
  // The fill starts at the thumb's squashed edge, so its cap stays under the disc.
  const back = Math.min(0, at + r * squash)
  // In the fill's own box: where the tail's cap and the thumb sit.
  const tailAt = Math.max(0, s.tail.x - off - back)
  const headAt = Math.max(0, at - off - back)
  const speed = clamp(Math.abs(s.x.v) / (22 * g.d))
  // Against the start the wall gives a little; past the end the track stretches after the thumb.
  const lead = Math.min(OVERFLOW, WALL_GIVE * Math.min(g.pad, Math.max(0, -at)))
  const stretch = Math.min(OVERFLOW, RUBBER_TRACK * Math.max(0, at - g.travel))
  const sx = (1 + STRETCH_W * speed) * (1 - squash) * (1 + POP * s.popX.x)
  const sy = (1 - STRETCH_H * speed) * (1 + SQUASH_TALL * squash) * (1 + POP * s.popY.x)
  const fade = (1 - 0.7 * p) * (1 - smooth(0, 1 / 3, c))
  // The membrane: how far the held thumb pushes the track outward, and how wide that bell is.
  const amp = Math.max(0, s.swell.x) * BULGE * g.height * (1 + BULGE_SPEED * speed)
  const reach = (BULGE_REACH * g.d) / 2
  // Lying only under the thumb, the fill would just fringe its edge: under the flat disc it waits
  // hidden, and under the glass it shows only as far as the glass is clear.
  const out = Math.max(tailAt, headAt) - 0.5
  const veil = fillOn ? lerp(lensOn ? clamp(s.press.x) : 0, 1, clamp(out / FILL_SHOWN)) : 0
  const shift = 12 * p
  const width = g.width - off + lead + stretch
  const fillWidth = Math.max(tailAt, headAt) + g.d
  return {
    shown: at,
    stretch: [sx, sy],
    trackLeft: off - lead,
    trackRight: -stretch,
    fillAt: off + back,
    fillWidth,
    fillBox: Math.max(fillWidth, g.travel + g.d - off - back),
    fillPath: fillOutline(g, tailAt, headAt, amp * FILL_BULGE, reach),
    veil,
    bedPath: bedOutline(g, width, g.pad + at + r - off + lead, amp, reach),
    labelShift: shift,
    copyShift: shift - off - back,
    fade,
    status: smooth(0.5, 1, c),
    spin: clamp(s.spin.x),
    dissolve: clamp(s.dissolve.x),
    morph: clamp(s.morph.x),
    swap: clamp(s.swap.x),
    progress: p,
  }
}
