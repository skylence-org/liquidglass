/**
 * What the renderer does where the copy from its surface to a glass's canvas (surface.ts, handOff) is slow. Chromium and
 * WebKit copy on the GPU, in some hundredths of a ms. Firefox reads the pixels back (Bugzilla 1163426), and those of the
 * whole surface, whatever the part that is copied. So where copies are slow the surface is kept as small as the glass
 * being drawn, not as large as the largest one so far.
 *
 * The browser is not asked for its name: the time the copies take decides.
 */

import type { RenderResult } from './render-job.ts'
import { fit, handOff, isRoomy, type Surface } from './surface.ts'

/** A copy that takes longer than this is slow, in ms. */
const SLOW_MS = 1

/** How sure it takes to be that copies are slow: three clearly slow ones. And as much the other way, to be sure that they are not. */
const SURE = 3

/**
 * Whether copies are slow, by the ones timed so far: one spike does not say so, nor does one fast copy take it back. Each
 * counts by how far it is from SLOW_MS, not by its side of it, as on most pages Firefox's clock tells whole ms alone: of
 * copies of 1.7 ms some take 1 and most take 2.
 */
type Verdict = { slow: boolean; sure: number }

const unheard = (): Verdict => ({ slow: false, sure: 0 })

function hear(verdict: Verdict, ms: number): void {
  verdict.sure = Math.min(SURE, Math.max(0, verdict.sure + Math.min(ms, 2 * SLOW_MS) - SLOW_MS))
  if (verdict.sure === SURE) verdict.slow = true
  else if (verdict.sure === 0) verdict.slow = false
}

export class Copies {
  readonly #clock: { now(): number }
  readonly #copy: typeof handOff
  /** Of the copies from a surface larger than what was copied: slow ones have it kept tight, until every glass rests. */
  #roomy = unheard()

  constructor(clock: { now(): number }, copy: typeof handOff = handOff) {
    this.#clock = clock
    this.#copy = copy
  }

  /** Makes room on the surface for what is drawn next (device px), and no more than that where copies from a larger one are slow. */
  fit(surface: Surface, width: number, height: number): void {
    fit(surface, width, height, this.#roomy.slow)
  }

  /** Copies what was just drawn to `target` (handOff), and times it. */
  handOff(surface: Surface, target: HTMLCanvasElement, width: number, height: number): RenderResult {
    const before = this.#clock.now()
    const result = this.#copy(surface, target, width, height)
    if (isRoomy(surface, width, height)) hear(this.#roomy, this.#clock.now() - before)
    return result
  }

  /** Every glass rests, and the surface is given back: whether a larger one is slow is found out again. */
  idle(): void {
    this.#roomy = unheard()
  }
}
