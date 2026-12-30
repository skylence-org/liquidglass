/**
 * How long the wave's colour stays on the edges of the screen, by where a ring leaves from. The wave model
 * (wave-model.ts) clears the edges outwards from the source, on times of its own: tuned for a source well inside
 * the screen, as the original's slide on its landing is. Beside an edge that edge comes first and is dark before
 * the ring has reached the far one. So the glow waits: the nearest edge lets go as long after the ring has come to
 * the last edge as it does on that landing. It ends when it did, and so does the wave.
 */

import { bezierEase, COVER_ZONE, type Rect, type WaveStyle } from './wave-model.ts'

/** An edge has lost nine tenths of its glow once the clearing is this share of `rimSoftness` past it. */
const GONE = 0.6
/**
 * How long after the ring has come to the last edge that is so of the nearest one's glow, and of its bright line (s):
 * read off the wave model with the end of the original landing's slide as the source (1026, 620 of 1728 × 1000).
 */
const AFTER = { rim: 0.28, line: 1.49 }
/** The least of its own time a fade is left with, however late it begins. */
const LEAST = 0.4

/** How far past the farthest corner the front goes on (points): the model's own cover zone and overshoot. */
const RUNS_ON = COVER_ZONE + 100

/** The inverse of the model's curve for the edges (RIM_EASING there): when, for how far. An easing with its axes swapped. */
const rimAt = bezierEase(0, 0.42, 1, 0.58)

/** The edges' times: when their glow begins to go and how long that takes, and the same for the line on them. */
export const TIMES = ['linger', 'rimFade', 'hairlineLinger', 'hairlineFade'] as const

/** `style` with the edges' times for a ring from `src` on a screen of `width` × `height`, in points. */
export function lingering(style: WaveStyle, src: Rect, width: number, height: number): WaveStyle {
  const x = src.x + src.w / 2
  const y = src.y + src.h / 2
  const edges = [x, y, width - x, height - y]
  const near = Math.max(0, Math.min(...edges))
  // As waveFront has them: where the ring begins and its farthest corner, how far it runs, and how far the clearing does.
  const start = Math.min(src.w, src.h) / 2
  const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y))
  const { easeX1 = 0.22, easeY1 = 1, easeX2 = 0.36, easeY2 = 1, swell, rimSoftness, travel } = style
  const frontAt = bezierEase(easeY1, easeX1, easeY2, easeX2)
  const reached = travel * frontAt((Math.max(...edges) - start) / (reach + swell + RUNS_ON - start))
  const passed = rimAt((near - start + (1 + GONE) * rimSoftness) / (reach + swell + 2 * rimSoftness - start))
  /** When a fade of `fade` s from `from` on has to begin, to end when it did and be at the nearest edge `after` the ring is at the last. */
  const begin = (from: number, fade: number, after: number): number => {
    const end = from + fade
    const wanted = (reached + after - end * passed) / (1 - passed)
    return Math.min(Math.max(from, wanted), end - LEAST * fade)
  }
  const line = style.linger + style.hairlineLinger
  const linger = begin(style.linger, style.rimFade, AFTER.rim)
  const lineFrom = begin(line, style.hairlineFade, AFTER.line)
  return {
    ...style,
    linger,
    rimFade: style.linger + style.rimFade - linger,
    hairlineLinger: lineFrom - linger,
    hairlineFade: line + style.hairlineFade - lineFrom,
  }
}
