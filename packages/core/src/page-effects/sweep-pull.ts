/*!
 * Ported from Liquid Glass UI's glass-sweep.ts (github.com/bilalgursen/liquid-glass, 64e8148): the turn of
 * a page behind a wave, after glimm (glimm.dev, Noman Ijaz) and Distortion Waves (Jakub Antalik). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/** The page leans in as a slide is pulled, before the sweep that the slide starts. */

import { core as coreOf } from './hook.ts'
import { clamp } from './lean-math.ts'
import { SWEEP, type SweepFrom } from './sweep-numbers.ts'
import { drive, leanAround, pulling, type Pulled } from './sweep-turn.ts'
import { canSweep, reduced, slideOf, sweepFrom } from './sweep.ts'

/** How far along a slide is (0 to 1). */
const alongOf = (slide: Element): number =>
  clamp(
    Number(
      (slide instanceof HTMLElement ? slide.dataset['glassValue'] : undefined) ?? slide.getAttribute('aria-valuenow'),
    ) / 100 || 0,
  )

/** The page leaned in for this slide (or what else is pressed), flat; null where nothing was started. */
export function leanFor(slide: Element, from: SweepFrom): Pulled | null {
  const { at, keep, span, above } = sweepFrom(slide, from)
  const lean = leanAround(at, span, keep, above)
  if (lean === null) return null
  // (Its field goes on the page once the picture of the page is in: until then it has not ended, unless it says so.)
  let shown: boolean | null = null
  void lean.ready.then((ready) => {
    shown = ready
  })
  return { lean, gather: 0, haze: 0, ended: () => shown === false || (shown === true && !lean.canvas.isConnected) }
}

/** One slide and the lean it has the page in. */
class Pull {
  readonly #slide: Element
  readonly #from: SweepFrom
  /** A finger or a key is down on the slide. */
  #down = false
  /** It is a finger: it has let go once it says so, and not when the focus leaves (a press on the thumb itself moves that). */
  #finger = false
  #watching = false
  #mine: Pulled | null = null
  #rest: (() => void) | null = null

  constructor(slide: Element, from: SweepFrom) {
    this.#slide = slide
    this.#from = from
  }

  readonly press = ({ type }: Event): void => {
    this.#down = true
    this.#finger = type === 'pointerdown'
    const core = coreOf()
    if (this.#watching || core === null || !canSweep() || reduced()) return
    this.#watching = true
    this.#rest = drive(core, this.#step)
  }

  readonly lift = ({ type }: Event): void => {
    if (type === 'focusout' && this.#finger) return
    this.#down = false
  }

  stop(): void {
    this.#rest?.()
    this.#watching = false
    this.#drop()
  }

  #drop(): void {
    if (this.#mine !== null && pulling.now === this.#mine) {
      pulling.now = null
      this.#mine.lean.end()
    }
    this.#mine = null
  }

  /** One frame of a pull; false once the page is the page again. */
  readonly #step = (): boolean => {
    this.#watching = this.#lean()
    return this.#watching
  }

  #lean(): boolean {
    // The sweep has taken the lean: it is no longer this one's to move.
    if (this.#mine !== null && pulling.now !== this.#mine) {
      this.#mine = null
      return false
    }
    const along = alongOf(this.#slide)
    // The picture of the page is taken as the thumb first moves, not on the press.
    if (this.#mine === null && along > 0 && SWEEP.drag > 0) {
      this.#mine = leanFor(this.#slide, this.#from)
      if (this.#mine === null) this.#down = false
      else pulling.now = this.#mine
    }
    // Let go and back at the start, or ended on the way by a scroll: the page is the page again.
    if (this.#mine !== null && ((along <= 0 && !this.#down) || this.#mine.ended())) {
      this.#drop()
      this.#down = false
    }
    const mine = this.#mine
    if (mine === null) return this.#down
    const k = along ** Math.max(0.05, SWEEP.dragCurve)
    mine.gather = SWEEP.drag * k
    mine.haze = SWEEP.dragHaze * k
    mine.lean.lean(mine.gather, mine.haze)
    return true
  }
}

/**
 * The page leans in as a slide is pulled, before its sweep: `SWEEP.drag` of the way by the end of the track,
 * back with the thumb when it is let go early. The `sweepPage` that the slide's `onConfirm` calls takes the
 * lean from where the slide left it. `slide` is the slide to confirm, or anything in it: how far along it is, is
 * read from its `data-glass-value`, in per cent (from the `aria-valuenow` of a slide of your own with
 * `role="slider"`). `from` is where the wave will come from, when it is not `SWEEP.from`. Returns what stops it.
 * Nothing leans where no sweep would play, nor under reduced motion.
 */
export function pullPage(slide: Element, from: SweepFrom = SWEEP.from): () => void {
  const slider = slideOf(slide)
  const pull = new Pull(slider, from)
  const listeners = new AbortController()
  const { signal } = listeners
  for (const type of ['pointerdown', 'keydown']) slider.addEventListener(type, pull.press, { signal })
  for (const type of ['pointerup', 'pointercancel', 'keyup', 'focusout'])
    slider.addEventListener(type, pull.lift, { signal })
  return () => {
    listeners.abort()
    pull.stop()
  }
}
