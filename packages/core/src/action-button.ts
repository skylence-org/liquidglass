/*!
 * Ported from GlassActionButton of Liquid Glass UI (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-action-button.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

import { adopt, remember, type ActionParts } from './action-markup.ts'
import { leanIn, loadSweep, settle, turnOf, type GlassActionSweep } from './action-sweep.ts'
import { createGlass, type Glass, type GlassOptions } from './glass.ts'

/** Where the action is: at rest, running, or done. */
export type GlassActionState = 'idle' | 'pending' | 'success'

/**
 * Letter by letter: each letter takes 0.25 s on a strong ease-out (Emil Kowalski's timing) and
 * starts 0.01 s after the one before it. A label that changes in one piece would take 0.25 s;
 * the check has drawn itself 0.54 s in. On a success the glass stays swollen until the label and
 * the check are in, and SUCCESS_WAIT seconds longer.
 */
const LETTER = { duration: 0.25, gap: 0.01 }
const CHECK = 0.54
const SUCCESS_WAIT = 0.6
/** The CSS tier's swell on a success: it comes in, stays as long as the glass would, and lets go. */
const SWELL = { scale: 1.06, rise: 0.15, fall: 0.3 }

/** What a button of this kind can be told after it is made (the glass's own options are those it was made with). */
export type GlassActionLive = {
  /** Runs on press. Return a promise to stay pending until it settles. */
  onAction: () => unknown
  /** Called when `onAction` throws or rejects, also when the button has been reset meanwhile; the button returns to idle. */
  onActionError?: ((error: unknown) => void) | undefined
  /** The idle label, and the button's accessible name. Default: what is written in the button. */
  label?: string | undefined
  /** Label while `onAction` runs. Default: the idle label. */
  pendingLabel?: string | undefined
  /** Label after `onAction` succeeds. Default: the idle label. */
  successLabel?: string | undefined
  /** Replaces the idle label after a failure, until the next press. Default: the idle label. */
  errorLabel?: string | undefined
  /** Milliseconds after a success before the button goes back to idle. 0 (default) stays. */
  resetAfter?: number | undefined
  /**
   * Turns the page on a success: the page leans in towards the button from the press on and while the action runs (a
   * press that comes to nothing lets it go), then a ring of colour opens out of the button and the success lands behind
   * it, with whatever `change` did to the page. `true` is the turn alone. Where no sweep can play (reduced motion, no
   * WebGL, no view transitions) the button behaves as it does without it, and `change` is still called. One per app,
   * not one per button.
   */
  sweep?: boolean | GlassActionSweep | undefined
}

export type GlassActionButtonOptions = Pick<
  GlassOptions,
  'refraction' | 'bevel' | 'tint' | 'material' | 'backdrop' | 'live' | 'pull' | 'tier'
> &
  GlassActionLive & {
    /** Height 32, 40 or 48 px, with its padding and type. Default `md`. */
    size?: 'sm' | 'md' | 'lg' | undefined
  }

export type GlassActionButton = {
  readonly state: GlassActionState
  /** The last action failed: the idle label gives way to `errorLabel` until the next press. */
  readonly failed: boolean
  /** The glass of the button. */
  readonly glass: Glass
  /** Changes what the button does and says (the callbacks, the labels, `resetAfter`). */
  set(live: Partial<GlassActionLive>): void
  /** Returns to idle from wherever the button is; the result of an action still running no longer reaches the button. */
  reset(): void
  /** Takes the button off: the glass, the listeners and what was written on the element go, and the element is left as it was found. */
  destroy(): void
}

function glassOptions(o: GlassActionButtonOptions): GlassOptions {
  const { refraction, bevel, tint, material, backdrop, live, pull, tier } = o
  return {
    interactive: true,
    droplet: true,
    ...(refraction === undefined ? {} : { refraction }),
    ...(bevel === undefined ? {} : { bevel }),
    ...(tint === undefined ? {} : { tint }),
    ...(material === undefined ? {} : { material }),
    ...(backdrop === undefined ? {} : { backdrop }),
    ...(live === undefined ? {} : { live }),
    ...(pull === undefined ? {} : { pull }),
    ...(tier === undefined ? {} : { tier }),
  }
}

class ActionView implements GlassActionButton {
  readonly glass: Glass
  readonly #element: HTMLButtonElement
  readonly #win: Window | null
  readonly #parts: ActionParts
  readonly #first: string
  readonly #live: GlassActionLive
  readonly #forget: () => void
  readonly #restore: () => void
  readonly #sized: ResizeObserver | null
  readonly #clear: boolean
  #state: GlassActionState = 'idle'
  #failed = false
  #touched = false
  /** The label shown, so that a label that is shown already is not played again. */
  #shown: string | null = null
  /** Counts the presses and the resets: a result that comes back to an older one is dropped. */
  #run = 0
  #alive = true
  #timer = 0
  /** Lets go of the page that a press has leaned in (`sweep`). */
  #letGo: (() => void) | null = null

  constructor(element: HTMLButtonElement, options: GlassActionButtonOptions) {
    this.#element = element
    this.#win = element.ownerDocument.defaultView
    const { parts, idle, restore } = adopt(element, options.label)
    this.#parts = parts
    this.#first = idle
    this.#restore = restore
    this.#live = { ...options, label: idle }
    this.#clear = options.material !== 'tinted'
    if (turnOf(options.sweep) !== null) void loadSweep()
    this.glass = createGlass(element, glassOptions(options))
    this.#forget = remember(element, options.size)
    this.#sized = this.#win === null ? null : new ResizeObserver(this.#measure)
    this.#sized?.observe(parts.sizer)
    element.addEventListener('click', this.#press)
    element.addEventListener('pointerdown', this.#held)
    element.addEventListener('keydown', this.#held)
    this.#write(false)
    this.#measure()
  }

  get state(): GlassActionState {
    return this.#state
  }

  get failed(): boolean {
    return this.#failed
  }

  set(next: Partial<GlassActionLive>): void {
    Object.assign(this.#live, next)
    if (turnOf(next.sweep) !== null) void loadSweep()
    if (turnOf(this.#live.sweep) === null) this.#letGo?.()
    const name = this.#element.querySelector('[data-glass-name]')
    if (name !== null) name.textContent = this.#idle()
    this.#write(this.#touched)
  }

  reset(): void {
    this.#run++
    this.#failed = false
    this.#move('idle')
  }

  destroy(): void {
    if (!this.#alive) return
    this.#alive = false
    this.#win?.clearTimeout(this.#timer)
    this.#element.removeEventListener('click', this.#press)
    this.#element.removeEventListener('pointerdown', this.#held)
    this.#element.removeEventListener('keydown', this.#held)
    this.#letGo?.()
    this.#sized?.disconnect()
    this.glass.destroy()
    this.#parts.label.style.removeProperty('width')
    this.#forget()
    this.#parts.status.textContent = ''
    this.#show(this.#first, false)
    this.#restore()
  }

  #idle(): string {
    return this.#live.label ?? this.#first
  }

  /** What the label says in this state. */
  #label(): string {
    if (this.#state === 'pending') return this.#live.pendingLabel ?? this.#idle()
    if (this.#state === 'success') return this.#live.successLabel ?? this.#idle()
    return this.#failed ? (this.#live.errorLabel ?? this.#idle()) : this.#idle()
  }

  /** What the live region says: the label of what has happened, nothing at rest. */
  #said(): string {
    if (this.#state === 'pending') return this.#live.pendingLabel ?? ''
    if (this.#state === 'success') return this.#live.successLabel ?? ''
    return this.#failed ? (this.#live.errorLabel ?? '') : ''
  }

  /** Writes the label, letter by letter once the button has been pressed (never on load). */
  #show(text: string, animate: boolean): void {
    const { text: box, sizer } = this.#parts
    if (text === this.#shown && box.firstElementChild !== null) return
    this.#shown = text
    sizer.textContent = text
    const letters = Array.from(text, (char, i) => {
      const letter = this.#element.ownerDocument.createElement('span')
      if (animate) letter.dataset['glassLetter'] = ''
      letter.style.setProperty('--glass-c', String(i))
      letter.textContent = char
      return letter
    })
    box.replaceChildren(...letters)
  }

  #write(animate: boolean): void {
    const element = this.#element
    const state = this.#state
    element.dataset['state'] = state
    element.dataset['glassDroplet'] = state === 'idle' ? 'apart' : 'merged'
    element.toggleAttribute('aria-busy', false)
    if (state === 'pending') element.setAttribute('aria-busy', 'true')
    if (state === 'idle') element.removeAttribute('aria-disabled')
    else element.setAttribute('aria-disabled', 'true')
    this.#show(this.#label(), animate)
    this.#parts.status.textContent = this.#said()
  }

  readonly #measure = (): void => {
    this.#parts.label.style.width = `${this.#parts.sizer.offsetWidth}px`
  }

  #move(state: GlassActionState): void {
    this.#win?.clearTimeout(this.#timer)
    this.#state = state
    this.#write(this.#touched)
    const { resetAfter } = this.#live
    if (state === 'success' && resetAfter !== undefined && resetAfter > 0) {
      this.#timer =
        this.#win?.setTimeout(() => {
          this.#move('idle')
        }, resetAfter) ?? 0
    }
  }

  /** How long the swell holds on a success: the label's own entrance (the check's, if longer), then the wait. */
  #swollen(): number {
    const entrance = this.#touched
      ? LETTER.duration + LETTER.gap * Math.max(0, Array.from(this.#label()).length - 1)
      : 0
    return Math.max(entrance, this.#touched ? CHECK : 0) + SUCCESS_WAIT
  }

  /** The glass swells once; where it is not drawn (the css tier), the element does, unless motion is reduced. */
  #swell(): void {
    const hold = this.#swollen()
    const win = this.#win
    if (this.glass.pulse(hold) || win === null || win.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const total = SWELL.rise + hold + SWELL.fall
    this.#element.animate?.(
      [
        { scale: '1' },
        { scale: String(SWELL.scale), offset: SWELL.rise / total },
        { scale: String(SWELL.scale), offset: (SWELL.rise + hold) / total },
        { scale: '1' },
      ],
      { duration: total * 1000, easing: 'ease-out' },
    )
  }

  /** A press begins, with the main button or a key that clicks: the page leans in for the turn it may start. */
  readonly #held = (event: PointerEvent | KeyboardEvent): void => {
    const presses = 'key' in event ? !event.repeat && [' ', 'Enter'].includes(event.key) : event.button === 0
    const turn = turnOf(this.#live.sweep)
    if (!presses || turn === null || this.#state !== 'idle' || this.#element.matches(':disabled')) return
    this.#letGo = leanIn(this.#element, turn)
  }

  readonly #press = (event: MouseEvent): void => {
    if (this.#state !== 'idle') {
      // Running or done: a press is not another action (nor a second submit of its form).
      event.preventDefault()
      return
    }
    this.#touched = true
    this.#element.dataset['glassTouched'] = ''
    this.#failed = false
    const id = ++this.#run
    this.#move('pending')
    // (An action that throws at once fails as one whose promise rejects does.)
    const work = new Promise<unknown>((done) => {
      done(this.#live.onAction())
    })
    // A result that comes back after a reset, or after the button is gone, no longer reaches the button.
    const current = (): boolean => this.#alive && id === this.#run
    const land = (): void => {
      if (!current()) return
      this.#move('success')
      this.#swell()
    }
    const fail = (error: unknown): void => {
      if (current()) {
        this.#failed = true
        this.#move('idle')
      }
      this.#live.onActionError?.(error)
    }
    settle(work, { land, fail, current, turn: turnOf(this.#live.sweep), button: this.#element, clear: this.#clear })
  }
}

/**
 * Makes a `<button>` a button for one async action, after Liquid Glass UI's GlassActionButton. A
 * real button: focus, the keys, `disabled` and forms are the browser's own. Press it and
 * `onAction` runs; return its promise and the button stays pending until it settles:
 *
 * - idle: the label, and the arrow of the droplet beside it;
 * - pending (`data-state="pending"`): the pending label, a spinner where the arrow was, `aria-busy`;
 * - success: the success label, a check that draws itself in, and the glass swells once (`glass.pulse`:
 *   it is lit as by a press at its centre, and the label and the icon stretch with it);
 * - a failure: back to idle, `errorLabel` in the label's place until the next press, `onActionError` called.
 *
 * Pending and done, a press does nothing (the button is `aria-disabled`, and keeps focus). A label
 * that changes does it letter by letter, each out of a blur and the dark, after the first press.
 * The element gets `data-state` and `data-glass-droplet` (`apart` at rest, `merged` otherwise): the glass
 * draws the droplet from it, as the one droplet of its own pass. The markup is built from the button's text, or it is the markup
 * GlassActionButton renders (React): see action-markup.ts. glass.css lays it out
 * (`data-glass-action-button`).
 */
export function createActionButton(element: HTMLButtonElement, options: GlassActionButtonOptions): GlassActionButton {
  return new ActionView(element, options)
}
