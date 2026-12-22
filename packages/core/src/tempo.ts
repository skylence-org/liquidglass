/**
 * The kit's two tempos, after Liquid Glass UI's (github.com/bilalgursen/liquid-glass, ce60ac1: engine.ts, GlassTempo). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 *
 * `default`: every motion at the time it was made with. `quick`: the same motions in less time, after Emil Kowalski's rules
 * for interface motion: a list or a menu that opens is in place by 250 ms and gone by 200, a disclosure by 300, a label
 * that changes by 250. Only the time changes, never the shape. The page's tempo is `setGlassTempo`'s (it also marks
 * `<html data-glass-tempo>`); a component's `tempo` option overrides it for that one.
 */

export type GlassTempo = 'default' | 'quick'

let page: GlassTempo = 'default'
const listeners = new Set<() => void>()

/** The page's tempo. */
export const glassTempo = (): GlassTempo => page

/** Sets the page's tempo, for every component that has no `tempo` of its own, those already on the page included. */
export function setGlassTempo(tempo: GlassTempo): void {
  page = tempo
  if (typeof document !== 'undefined') {
    if (tempo === 'quick') document.documentElement.dataset['glassTempo'] = 'quick'
    else delete document.documentElement.dataset['glassTempo']
  }
  for (const listener of listeners) listener()
}

/** Told whenever the page's tempo changes (for React: useGlassTempo). Returns what stops listening. */
export function onGlassTempo(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** A component's tempo: its own `tempo`, else the page's. */
export const tempoOf = (own?: GlassTempo): GlassTempo => own ?? page

/**
 * Marks `element` `data-glass-tempo="quick"` while it plays quick (its own tempo, else the page's), for the CSS that keys on
 * its own attribute, and keeps it so as the page changes. Returns what stops that and takes the mark off.
 */
export function markTempo(element: HTMLElement, own?: GlassTempo): () => void {
  const mark = (): void => {
    if (tempoOf(own) === 'quick') element.dataset['glassTempo'] = 'quick'
    else delete element.dataset['glassTempo']
  }
  mark()
  const stop = onGlassTempo(mark)
  return () => {
    stop()
    delete element.dataset['glassTempo']
  }
}
