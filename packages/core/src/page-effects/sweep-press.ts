/**
 * The page leans in under a press, before the sweep that the press starts: pullPage (sweep-pull.ts) for a control with
 * no track. The press takes the time that a slide's pull takes from the finger.
 */

import { core as coreOf, type Core } from './hook.ts'
import { clamp, GATHER } from './lean-math.ts'
import { LANDING_TURN, SWEEP, type SweepFrom, type SweepNumbers } from './sweep-numbers.ts'
import { leanFor } from './sweep-pull.ts'
import { drive, pulling, type Pulled } from './sweep-turn.ts'
import { canSweep, reduced } from './sweep.ts'

/** What ends a press: on the window, as a pointer let go beside the control is not heard on the control. (Whatever key: with Cmd held, macOS says nothing of the others.) */
const LIFTS = ['pointerup', 'pointercancel', 'keyup', 'contextmenu', 'blur'] as const

/** One press and the lean it has the page in: in while it is held, back once it is let go, until a sweep takes it. */
class Press {
  readonly control: Element
  readonly #numbers: SweepNumbers
  readonly #mine: Pulled
  readonly #listeners = new AbortController()
  readonly #rest: () => void
  #down = true
  /** How far in the press has the page (0 to 1), as a slide is along its track. */
  #along = 0
  #last = performance.now()

  constructor(core: Core, control: Element, numbers: SweepNumbers, mine: Pulled) {
    this.control = control
    this.#numbers = numbers
    this.#mine = mine
    pulling.now = mine
    const { signal } = this.#listeners
    for (const type of LIFTS)
      addEventListener(
        type,
        ({ target }) => {
          // (The window's own blur alone: a press blurs the field that had the focus.)
          if (type !== 'blur' || target === window) this.#down = false
        },
        { capture: true, signal },
      )
    this.#rest = drive(core, this.#step)
  }

  /** Whether the lean is still this press's: no sweep, and no other press, has taken it. */
  get on(): boolean {
    return pulling.now === this.#mine && !this.#mine.ended()
  }

  /** Pressed again on the way back. */
  again(): void {
    this.#down = true
  }

  readonly stop = (): void => {
    this.#rest()
    this.#listeners.abort()
    if (pulling.now !== this.#mine) return
    pulling.now = null
    this.#mine.lean.end()
  }

  readonly #step = (): boolean => {
    const now = performance.now()
    this.#along = clamp(this.#along + (now - this.#last) / (this.#down ? GATHER.in : -GATHER.release))
    this.#last = now
    // Taken by a sweep, ended by a scroll, or let go and flat again: over.
    if (!this.on || (this.#along <= 0 && !this.#down)) {
      this.stop()
      return false
    }
    const { drag, dragCurve, dragHaze } = this.#numbers
    const k = this.#along ** Math.max(0.05, dragCurve)
    this.#mine.gather = drag * k
    this.#mine.haze = dragHaze * k
    this.#mine.lean.lean(this.#mine.gather, this.#mine.haze)
    return true
  }
}

let press: Press | null = null

const nothing = (): void => {}

/**
 * The page leans in towards `control`, which is being pressed: call it as the press begins (`pointerdown`, `keydown`).
 * It leans to `SWEEP.drag` of the way and stays there while the press is held, and leans back by itself once it is let go,
 * wherever that is. The `sweepPage` that the click calls takes the lean from where it is. `from` is where the wave will
 * come from, `tune` the numbers of that turn. Returns what stops it at once. Nothing leans where no sweep would play,
 * under reduced motion, nor with `tune: { drag: 0 }`.
 */
export function pressPage(
  control: Element,
  { from = LANDING_TURN.from, tune }: { from?: SweepFrom | undefined; tune?: Partial<SweepNumbers> | undefined } = {},
): () => void {
  if (press?.on === true && press.control === control) {
    press.again()
    return press.stop
  }
  const numbers: SweepNumbers = { ...SWEEP, ...tune }
  const core = coreOf()
  if (core === null || !(numbers.drag > 0) || !canSweep() || reduced()) return nothing
  const mine = leanFor(control, from)
  if (mine === null) return nothing
  press?.stop()
  press = new Press(core, control, numbers, mine)
  return press.stop
}
