/**
 * A glass that something else draws with for a while. A popup that grows out of its button is one shape on two canvases
 * (popup-growth.ts): it sits on the glass of both, steps and measures them together at the start of a frame, and says what
 * each draws. The glass itself (backdrop.ts) knows only this: a guest may change what it draws, or have it draw nothing.
 */

import type { LookInput } from './look.ts'

/** What a glass draws on a frame: its look, and where its layout box is on screen. */
export type Seen = {
  look: LookInput
  left: number
  top: number
  /** The scale a hover or a press has written on the element. */
  swell: number
}

/** The same as a guest has it: what is undone of the element's own scale on the canvas, and more of the canvas's style. */
export type Part = { look: LookInput; left: number; top: number; undo?: readonly [number, number]; style?: string }

/** Given what the glass would draw, what it draws instead; null: nothing. */
export type Guest = (own: Seen) => Part | null

/** What a glass does for its guest. */
export type Host = {
  /** Measures the glass now. Null where it is not drawn. */
  seen(): Seen | null
  /** Steps the glass by `dt` seconds and measures it, ahead of its own frame, which then does neither. Null where it is not drawn. */
  ahead(dt: number): Seen | null
  wake(): void
  /** What has just been written on the element is no change of its look. */
  quiet(): void
  /** The glass swells once, as under a hover, and lets go. */
  nod(): void
  /** The light of a press at its middle, unless it is lit already; or what is `left` of one (1: a press), going out. */
  light(left?: number): void
}

const hosts = new WeakMap<Element, Host>()
const guests = new WeakMap<Element, Guest>()

/** The glass drawn on `element` now, for a guest. */
export const hostOn = (element: Element): Host | undefined => hosts.get(element)

/** Who draws with the glass on `element`: it outlives the canvas, which goes and comes with a preference. */
export const guestOn = (element: Element): Guest | undefined => guests.get(element)

/** The glass on `element` takes guests from now on. Returns what ends that. */
export function openTo(element: Element, host: Host): () => void {
  hosts.set(element, host)
  return () => {
    if (hosts.get(element) === host) hosts.delete(element)
  }
}

/** Sits `guest` on the glass on `element`, or takes who sits there off (null). */
export function seat(element: Element, guest: Guest | null): void {
  if (guest === null) guests.delete(element)
  else guests.set(element, guest)
  hosts.get(element)?.wake()
}
