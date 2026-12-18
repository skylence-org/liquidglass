/*!
 * The drum of Liquid Glass UI's GlassCounter (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-counter.tsx), in its `follow` mode, as their RangeSlider shows its value with it. MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in switch-shader.ts. Its look and
 * timing are, by its own account, "Spinning counter" of Jakub Antalik's Transitions.dev.
 */

/**
 * A number whose digits roll to their new value, each on a drum of 0 to 9, the way the value
 * went: a digit that changes turns through the numbers up to its target (130 ms a number, each
 * column 90 ms after the one before), its neighbours pass smaller, dimmer and blurred, and the
 * target pulls back, springs past its place and settles. A number that changes while a drum still
 * turns goes on from where the drum is. Under reduced motion the new number is simply there.
 * Not glass: no renderer and no picture of the page. glass.css lays the drums out
 * (`data-glass-counter`).
 *
 * Left out of theirs: the counter mode (always onward, for a counter of its own), and their
 * formatting with Intl.NumberFormat (`locales`, `format`): the slider shows the text it is given
 * (its input's value), so a step of 0.1 shows 0.3 and a page rendered on a server shows the same
 * text as the browser.
 */

import { buildColumns, REEL, rest, sideBlur, start, step, type Column, type Tokens } from './counter-drum.ts'

export type GlassCounter = {
  /** Shows `text`, the number `value` written out: its digits roll there, the way the value went. */
  set(text: string, value: number): void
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

/**
 * Makes the number written in `element` (its text, as a server put it there) a counter whose
 * digits roll to each new number it is given.
 */
export function createCounter(element: HTMLElement): GlassCounter {
  const win = element.ownerDocument.defaultView
  const text = element.textContent
  const restore = mark(element, text)
  const s = { text, value: Number(text), cols: null as Column[] | null, raf: 0 }
  const set = (next: string, value: number): void => {
    // The same text again (a value that rounds to it): the drums are left as they are.
    if (s.cols !== null && next === s.text) {
      s.value = value
      return
    }
    if (win === null) return
    win.cancelAnimationFrame(s.raf)
    const before = s.cols
    const cols = buildColumns(element, next)
    const dir = value < s.value ? -1 : 1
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
  // The first number is shown as it was written; later ones roll.
  set(text, s.value)
  return {
    set,
    destroy: () => {
      win?.cancelAnimationFrame(s.raf)
      restore()
    },
  }
}
