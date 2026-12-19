/*!
 * The drum of Liquid Glass UI's GlassCounter (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-counter.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * switch-shader.ts. Its look and timing are, by its own account, "Spinning counter" of Jakub
 * Antalik's Transitions.dev.
 */

/**
 * A number whose digits roll to their new value, each on a drum of 0 to 9: a digit that changes
 * turns through the numbers up to its target (130 ms a number, each column 90 ms after the one
 * before), its neighbours pass smaller, dimmer and blurred, and the target pulls back, springs past
 * its place and settles. A number that changes while a drum still turns goes on from where the drum
 * is. Under reduced motion the new number is simply there. Not glass: no renderer and no picture of
 * the page. glass.css lays the drums out (`data-glass-counter`).
 *
 * As theirs: `follow` turns the drum the way the value went (a slider), and without it the drum
 * always turns onward (a counter of its own); `show` writes a number with Intl.NumberFormat
 * (`locales`, `format`). `set` shows the text it is given as it is (the slider's input value, so a
 * step of 0.1 shows 0.3). The same text on a server and in the browser needs `locales`: without it
 * the number is written in the language of whoever reads it.
 */

import { buildColumns, REEL, rest, sideBlur, start, step, type Column, type Tokens } from './counter-drum.ts'

export type GlassCounterOptions = {
  /** The drum turns the way the value went, up for a larger number and down for a smaller one. Default false: always onward. */
  follow?: boolean | undefined
  /** The language `show` writes a number in, as Intl.NumberFormat takes it. Default: the reader's. */
  locales?: Intl.LocalesArgument | undefined
  /** How `show` writes a number, as Intl.NumberFormat takes it. */
  format?: Intl.NumberFormatOptions | undefined
  /** The number the element's text is, for the first turn of a drum to know which way the value went. Default: the text read as a number. */
  value?: number | undefined
}

export type GlassCounter = {
  /** Shows `text`, the number `value` written out: its digits roll there. */
  set(text: string, value: number): void
  /** Shows `value`, written with the options' `locales` and `format`: its digits roll there. */
  show(value: number): void
  /** Stops the drums and puts the element back as it was found: its first text, and no `data-glass-counter`. */
  destroy(): void
}

/** Marks the element a counter, and returns what puts it back as it was found (its text too: a second counter on it reads that as its first number). */
function mark(element: HTMLElement, text: string | null): () => void {
  const was = Object.hasOwn(element.dataset, 'glassCounter')
  element.dataset['glassCounter'] = ''
  return () => {
    element.textContent = text
    if (!was) delete element.dataset['glassCounter']
  }
}

/** Hides the drums from a screen reader and gives it the number as one text instead (glass.css hides that from the eye). */
function speak(element: HTMLElement, text: string): void {
  for (const part of element.children) part.setAttribute('aria-hidden', 'true')
  const said = element.ownerDocument.createElement('span')
  said.dataset['glassCounterText'] = ''
  said.textContent = text
  element.append(said)
}

type State = { text: string; value: number; cols: Column[] | null; raf: number }

/** Turns the drums of `element` to `next`, the number `value` written out. */
function turn(element: HTMLElement, win: Window, s: State, next: string, value: number, follow: boolean): void {
  win.cancelAnimationFrame(s.raf)
  const before = s.cols
  const cols = buildColumns(element, next)
  const dir = follow && value < s.value ? -1 : 1
  const oldDigits = s.text.replaceAll(/\D/gu, '')
  Object.assign(s, { cols, text: next, value })
  if (before === null || win.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const c of cols) rest(c, c.digit)
    return
  }
  const em = Number(win.getComputedStyle(element).fontSize.replace(/px$/u, '')) || 16
  const o: Tokens = {
    offset: REEL.sideOffset * em,
    sideBlur: sideBlur(em),
    centerBlur: REEL.centerBlur * em,
    anticLift: REEL.anticLift * em,
  }
  const now = win.performance.now()
  for (const [i, c] of cols.entries()) start(c, i, cols.length, before, oldDigits, dir, now, o)
  const tick = (): void => {
    const t = win.performance.now()
    let running = false
    for (const c of cols) if (step(c, t, o)) running = true
    if (running) s.raf = win.requestAnimationFrame(tick)
  }
  tick()
}

/**
 * Makes the number written in `element` (its text, as a server put it there) a counter whose
 * digits roll to each new number it is given.
 */
export function createCounter(element: HTMLElement, options: GlassCounterOptions = {}): GlassCounter {
  const { follow = false, locales, format, value: first } = options
  const win = element.ownerDocument.defaultView
  const text = element.textContent
  const restore = mark(element, text)
  const s: State = { text, value: first ?? Number(text), cols: null, raf: 0 }
  // Inside an aria-hidden element (GlassCounter, the slider) the page says the number itself.
  const spoken = element.closest('[aria-hidden="true"]') === null
  const set = (next: string, value: number): void => {
    // The same text again (a value that rounds to it): the drums are left as they are.
    if (s.cols !== null && next === s.text) s.value = value
    else if (win !== null) {
      turn(element, win, s, next, value, follow)
      if (spoken) speak(element, next)
    }
  }
  const numbers = new Intl.NumberFormat(locales, format)
  // The first number is shown as it was written; later ones roll.
  set(text, s.value)
  return {
    set,
    show: (value) => {
      set(numbers.format(value), value)
    },
    destroy: () => {
      win?.cancelAnimationFrame(s.raf)
      restore()
    },
  }
}
