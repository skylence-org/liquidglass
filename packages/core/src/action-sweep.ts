/**
 * The page's turn on a success (page-effects' `sweepPage`, called from the button as Liquid Glass UI's
 * GlassActionButton calls it): the page effects are a module of their own, loaded here the first time a
 * button with a `sweep` is made or told one, so a build that never sweeps does not carry them. A press
 * before the module is in behaves as it does where no sweep can play.
 */

import type * as Effects from './page-effects/index.ts'
import type { SweepFrom, SweepNumbers } from './page-effects/sweep.ts'
import { HOST } from './swap-letters.ts'

/** The page's turn on a success: `sweepPage`'s own options, with the action as its work. */
export type GlassActionSweep = {
  /**
   * Turns the page as the band leaves: a navigation, or a state update. It runs inside a view transition, so
   * the new page has to be there when it returns or resolves. Left out, the band crosses the page as it is,
   * and the button's success is what has changed.
   */
  change?: (() => unknown) | undefined
  /** Where the band comes from: a side of the screen, or `center`, a ring out of the button (the default). */
  from?: SweepFrom | undefined
  /** Four colours of your own (hex), from the back of the band's wake to its front; `null` is the kit's palette. Default: `SWEEP.colors`. */
  colors?: readonly string[] | null | undefined
  /**
   * Numbers of `SWEEP` for this button's turn alone (a palette of its own, say), as `sweepPage` takes them, over those of
   * `LANDING_TURN`. `from` and `colors` win over it. With `drag: 0` the page does not lean in: the wave leaves once
   * the action is done (and `beat` ms later).
   */
  tune?: Partial<SweepNumbers> | undefined
}

let effects: typeof Effects | null = null
let loading: Promise<void> | null = null

/** Loads the page effects, once. Settles when they are in or could not be loaded (the next call tries again). */
export function loadSweep(): Promise<void> {
  loading ??= import('./page-effects/index.ts').then(
    (loaded) => {
      effects = loaded
    },
    () => {
      loading = null
    },
  )
  return loading
}

/** The sweep a button's option means: `true` is the band alone, and none is `null`. */
export function turnOf(sweep: boolean | GlassActionSweep | undefined): GlassActionSweep | null {
  if (sweep === true) return {}
  return sweep === false || sweep === undefined ? null : sweep
}

/** The numbers of a button's turn, and where it comes from: the original landing's (`LANDING_TURN`), with the button's own over them. */
function numbersOf(
  { LANDING_TURN }: typeof Effects,
  { from, tune }: GlassActionSweep,
): { from: SweepFrom; tune: Partial<SweepNumbers> } {
  const numbers = { ...LANDING_TURN, ...tune }
  return { from: from ?? numbers.from, tune: numbers }
}

/** The page leans in under a press on `button`, before its turn. Returns what lets it go at once; null where the effects are not in. */
export function leanIn(button: HTMLElement, turn: GlassActionSweep): (() => void) | null {
  return effects === null ? null : effects.pressPage(button, numbersOf(effects, turn))
}

/**
 * Settles once the pending label, letter by letter, and the spinner have come in on `button`, or the page is hidden,
 * where no animation ends. (Not after a time: a slow machine may not have drawn the first of it by then.)
 */
function shown(button: HTMLElement): Promise<unknown> {
  // (The letters are in a shadow tree of their own: swap-letters.ts.)
  const letters = [...button.querySelectorAll(HOST)].flatMap((host) => Array.from(host.shadowRoot?.children ?? []))
  const coming = [...letters, ...button.querySelectorAll('[data-glass-spinner]')]
    .flatMap((part) => part.getAnimations())
    // One that a page's own CSS holds, or runs for ever, never ends.
    .filter(({ playState, effect }) => playState === 'running' && effect?.getComputedTiming().endTime !== Infinity)
  const listening = new AbortController()
  const { signal } = listening
  const hidden = new Promise((resolve) => {
    button.ownerDocument.addEventListener('visibilitychange', resolve, { signal })
  })
  return Promise.race([Promise.allSettled(coming.map((animation) => animation.finished)), hidden]).finally(() => {
    listening.abort()
  })
}

/**
 * Turns the page behind a wave while `work` runs, and lands `change` (the success, and the caller's own change)
 * behind it. False where nothing can play (the effects are not in, no view transitions, a hidden page, a sweep on
 * the screen): then `change` is not called, and the caller lands it itself. `clear` glass shows the page, so the
 * ring crosses it as it crosses the page: kept clear of the ring, as a filled button is, it would be a hole of the
 * page's colour in the band. An action done at once turns the page when its pending label is there: the wave carries a
 * picture of the page as it was, and would carry the label half blurred.
 */
function sweepFor(
  button: HTMLElement,
  turn: GlassActionSweep,
  clear: boolean,
  work: Promise<unknown>,
  change: () => unknown,
): boolean {
  if (effects === null) return false
  const { from, tune } = numbersOf(effects, turn)
  // The lean the press has the page in is the sweep's from here on; a click with no press before it (a script, a screen reader) leans it in now.
  effects.pressPage(button, { from, tune })
  const ready = Promise.all([work, shown(button)]).then(() => work)
  // (A sweep that does not play hears nothing of it: the caller has the work's own failure.)
  ready.catch(() => null)
  return effects.sweepPage({
    ...effects.sweepFrom(button, from),
    ...(clear ? { under: null } : {}),
    colors: turn.colors,
    tune,
    work: ready,
    change,
  })
}

/** What a settled action does: lands the success (or the failure) itself, or behind the page's turn when it has one. */
export function settle(
  work: Promise<unknown>,
  {
    land,
    fail,
    current,
    turn,
    button,
    clear,
  }: {
    land: () => void
    fail: (error: unknown) => void
    /** False once a reset has cut the action off: what it settles to reaches nothing, the caller's change included. */
    current: () => boolean
    turn: GlassActionSweep | null
    button: HTMLElement
    clear: boolean
  },
): void {
  if (turn === null) {
    work.then(land, fail)
    return
  }
  // The success lands inside the sweep's change, with the caller's own, so that it is behind the band and not ahead of it.
  const change = (): unknown => {
    if (!current()) return undefined
    land()
    return turn.change?.()
  }
  // A failed action lets the page go by itself (sweepPage does that); the button is told here.
  if (sweepFor(button, turn, clear, work, change)) work.catch(fail)
  else work.then(change, fail)
}
