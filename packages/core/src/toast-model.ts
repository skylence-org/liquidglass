/**
 * The parts of a toaster that need no document: where each toast of a stack stands, whether a
 * swipe dismisses, and a timer that can wait. toast.ts puts them on the page; toast-model.test.ts
 * holds them to the numbers.
 */

/** Which edge of the screen the stack stands on. */
export type ToastSide = 'top' | 'bottom'
/** Where along that edge. */
export type ToastAlign = 'start' | 'center' | 'end'

/** The gap between the toasts of an open list (px). */
export const GAP = 10
/** How much of each toast behind the newest shows past the one before it, in a pile (px). */
export const PEEK = 10
/** How much smaller each toast behind the newest is than the one before it, in a pile. */
export const SHRINK = 0.05
/** The room the header of an open list takes, with the gap under it (px). */
export const HEAD = 54

/** Where one toast stands: its distance from the edge the stack hangs from, its scale and its stacking order. */
export type Place = { shift: number; scale: number; order: number; height: number }

/**
 * The places of a stack, newest first. Closed (a pile), every toast is as tall as the newest, shows
 * `PEEK` px past the one in front and is `SHRINK` smaller than it. Open (a list), each stands under
 * the ones before it with `GAP` between them, below a header of `head` px. `height` is what the
 * stack as a whole takes.
 */
export function placeStack(heights: readonly number[], open: boolean, head = 0): { places: Place[]; height: number } {
  const front = heights[0] ?? 0
  let shift = open ? head : 0
  const places = heights.map((own, index): Place => {
    const place: Place = open
      ? { shift, scale: 1, order: heights.length - index, height: own }
      : { shift: index * PEEK, scale: 1 - index * SHRINK, order: heights.length - index, height: front }
    shift += own + GAP
    return place
  })
  const last = places.at(-1)
  const height = last === undefined ? 0 : last.shift + last.height
  return { places, height: open ? height : front + Math.max(0, heights.length - 1) * PEEK }
}

/** How far (px) a swipe must travel to dismiss, or how fast (px per ms) it must be going when let go. */
export const SWIPE = { distance: 45, speed: 0.11 }

/**
 * Which way a toast may be swiped away: towards the edge it stands on (up at the top, down at the
 * bottom) and towards the side it is aligned to (right for `end`, left for `start`, either from the
 * middle).
 */
const along = (travel: number, allowed: -1 | 0 | 1 | 2): number => (allowed === 2 ? Math.abs(travel) : travel * allowed)

export function swipeAxes(side: ToastSide, align: ToastAlign): { x: -1 | 0 | 1 | 2; y: -1 | 1 } {
  // (2 is either way, from the middle.)
  return { x: align === 'end' ? 1 : align === 'start' ? -1 : 2, y: side === 'top' ? -1 : 1 }
}

/** What a swipe that moved `dx`, `dy` px in `ms` milliseconds does: the way it leaves, or nothing (it springs back). */
export function swipeResult(
  dx: number,
  dy: number,
  ms: number,
  side: ToastSide,
  align: ToastAlign,
): { x: number; y: number } | null {
  const axes = swipeAxes(side, align)
  const horizontal = along(dx, axes.x)
  const vertical = along(dy, axes.y)
  // The way it is mostly being pulled decides: a sideways drag and an upward one never add up.
  const sideways = Math.abs(dx) >= Math.abs(dy)
  const travel = sideways ? horizontal : vertical
  if (travel <= 0) return null
  const speed = travel / Math.max(1, ms)
  if (travel < SWIPE.distance && speed < SWIPE.speed) return null
  return sideways ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) }
}

/** A timeout that can wait: `pause` keeps what is left of it, `resume` goes on from there. */
export class PausableTimer {
  readonly #done: () => void
  #left: number
  #started = 0
  #handle: ReturnType<typeof setTimeout> | undefined

  constructor(ms: number, done: () => void) {
    this.#left = ms
    this.#done = done
  }

  get left(): number {
    return this.#handle === undefined ? this.#left : Math.max(0, this.#left - (Date.now() - this.#started))
  }

  /** Runs, or goes on running. Does nothing for a time that is not finite (a toast that stays). */
  resume(): void {
    if (this.#handle !== undefined || !Number.isFinite(this.#left)) return
    this.#started = Date.now()
    this.#handle = setTimeout(this.#done, this.#left)
  }

  /** Stops, keeping the time that is left. */
  pause(): void {
    if (this.#handle === undefined) return
    this.#left = this.left
    clearTimeout(this.#handle)
    this.#handle = undefined
  }

  /** Stops for good. */
  stop(): void {
    this.pause()
    this.#left = Number.POSITIVE_INFINITY
  }
}
