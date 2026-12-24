/**
 * What the renderer does where the copy from its surface to a glass's canvas (surface.ts, handOff) is slow. Chromium and
 * WebKit copy on the GPU, in some hundredths of a ms. Firefox reads the pixels back (Bugzilla 1163426): twelve glasses of
 * 200 x 200 under a moving mouse ran at 17 frames a second there on a screen of 2 device px per CSS px. It reads the
 * whole surface, whatever the part that is copied. So where copies are slow:
 *
 * - the surface is kept as small as the glass being drawn, not as large as the largest one so far (`fit`);
 * - glass whose own copy is slow even so is drawn at MOVING_DPR while it moves (`of`). (A control is not: from a surface
 *   its own size its copy costs little, and one moves at a time.)
 *
 * The browser is not asked for its name: the time the copies take decides. The lower resolution touches the glass's pass
 * and its copy alone (webgl.ts, #glassPass): its canvas lies in the page as it did, and its pictures of the backdrop keep
 * the screen's resolution. Glass is drawn in full on the frame it wakes and once it rests, when a resting glass is drawn
 * once more anyway (pictures.ts, Kept), so between the two it does not step up and down.
 */

import { backSkipOf } from './card-look.ts'
import { unitOf, type LookInput, type Put } from './look.ts'
import type { Box } from './mapping.ts'
import type { RenderResult } from './render-job.ts'
import { fit, handOff, isRoomy, type Surface } from './surface.ts'

/** The device px per CSS px of glass that moves, where its copy is slow. (Infinity takes the lower resolution out.) */
const MOVING_DPR = 1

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

/** One glass: whether its copies in full are slow from a surface no larger than it needs, and whether it has been drawn since it last rested. */
type Known = { full: Verdict; awake: boolean }

export class Copies {
  readonly #clock: { now(): number }
  readonly #copy: typeof handOff
  readonly #glass = new WeakMap<HTMLCanvasElement, Known>()
  readonly #listeners = new Set<(target: HTMLCanvasElement) => void>()
  /** Of the copies from a surface larger than what was copied: slow ones have it kept tight, until every glass rests. */
  #roomy = unheard()

  constructor(clock: { now(): number }, copy: typeof handOff = handOff) {
    this.#clock = clock
    this.#copy = copy
  }

  /** The look the glass of `target` is drawn with on this frame: its own, or while it moves, where its copy is slow, that at MOVING_DPR. */
  of(target: HTMLCanvasElement, look: LookInput): LookInput {
    if (look.dpr <= MOVING_DPR) return look
    let known = this.#glass.get(target)
    if (known === undefined) this.#glass.set(target, (known = { full: unheard(), awake: false }))
    const moving = known.awake
    known.awake = true
    return moving && known.full.slow ? { ...look, dpr: MOVING_DPR } : look
  }

  /** Makes room on the surface for what is drawn next (device px), and no more than that where copies from a larger one are slow. */
  fit(surface: Surface, width: number, height: number): void {
    fit(surface, width, height, this.#roomy.slow)
  }

  /** Copies what was just drawn to `target` (handOff), and times it. `inFull`: a glass, drawn at the screen's resolution; `shown`: the part of it that shows (null: all). */
  handOff(
    surface: Surface,
    target: HTMLCanvasElement,
    width: number,
    height: number,
    inFull = false,
    shown: Box | null = null,
  ): RenderResult {
    const before = this.#clock.now()
    const result = this.#copy(surface, target, width, height, shown)
    const ms = this.#clock.now() - before
    const known = inFull ? this.#glass.get(target) : undefined
    if (isRoomy(surface, width, height)) hear(this.#roomy, ms)
    else if (known !== undefined) hear(known.full, ms)
    return result
  }

  /** Hears a glass that moved at the lower resolution come to rest in full. Returns what stops listening. */
  onSharpened(listener: (target: HTMLCanvasElement) => void): () => void {
    this.#listeners.add(listener)
    return () => {
      this.#listeners.delete(listener)
    }
  }

  /** The glass of `target` rests: `draw` draws it once more, in full, and so is its next frame. */
  rest(target: HTMLCanvasElement, draw: () => void): void {
    const known = this.#glass.get(target)
    const stepped = known !== undefined && known.awake && known.full.slow
    this.wake(target)
    draw()
    this.wake(target)
    if (stepped) for (const listener of this.#listeners) listener(target)
  }

  /** The next frame of `target` is the first after a rest, or on an emptied canvas: it is drawn in full. */
  wake(target: HTMLCanvasElement): void {
    const known = this.#glass.get(target)
    if (known !== undefined) known.awake = false
  }

  /** Every glass rests, and the surface is given back: whether a larger one is slow is found out again. */
  idle(): void {
    this.#roomy = unheard()
  }
}

/** How wide the rim's line is, in design units, before uRimWidth: 1, but no finer than 1.1 device px (glass-shader.ts, rimW). */
const rimOf = (look: LookInput): number => Math.max(1.1 / (unitOf(look) * look.dpr), 1)

/**
 * What the glass shader is told of glass drawn at the lower resolution of `look` beside its uniforms. Its picture of the
 * backdrop is as fine as `full` asks for: it is read that many mip levels further down, where it is as a picture taken at
 * that resolution. And the rim's line, on small glass as wide as the device px allow, keeps the width it has at rest.
 */
export function putStep(full: LookInput, look: LookInput, put: Put): void {
  if (look === full) return
  put('uBackSkip', backSkipOf(full) - Math.log2(full.dpr / look.dpr))
  put('uRimWidth', rimOf(full) / rimOf(look))
}
