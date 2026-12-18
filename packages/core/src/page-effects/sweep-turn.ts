/*!
 * Ported from Liquid Glass UI's glass-sweep.ts (github.com/bilalgursen/liquid-glass, ce60ac1): the turn of
 * a page behind a wave, after glimm (glimm.dev, Noman Ijaz) and Distortion Waves (Jakub Antalik). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/** What a turn (sweep-wave.ts, sweep-band.ts) is given, and the pieces both take from the lean. */

import type { Core } from './hook.ts'
import { KEEP } from './sweep-dom.ts'
import { leanPage, type PageLean } from './lean.ts'
import type { SweepFrom, SweepNumbers } from './sweep-numbers.ts'

export type TurnArgs = {
  core: Core
  point: { x: number; y: number }
  keep: Element | undefined
  under: Element | null | undefined
  span: number | undefined
  above: number | undefined
  work: Promise<unknown>
  change: () => unknown
  /** The numbers of this turn: SWEEP's, with what the call brings of its own. */
  S: SweepNumbers
  from: SweepFrom
  colors: readonly string[] | null
}

/** A computed length in px, as a number. */
const px = (length: string): number => Number(length.replace('px', ''))

/**
 * The room a box marked `data-sweep-keep` leaves around its control: its narrowest padding, in CSS px. The
 * picture of the leaning page fades out over it, from the box's edge inwards, so the light a control casts
 * past its edge fades with it. The control itself (no box) has no room, and its picture ends at its edge.
 */
export function roomOf(keep: Element | undefined): number {
  if (keep?.hasAttribute(KEEP) !== true) return 0
  const style = getComputedStyle(keep)
  return Math.max(
    0,
    Math.min(px(style.paddingTop), px(style.paddingRight), px(style.paddingBottom), px(style.paddingLeft)) || 0,
  )
}

/**
 * The page's lean towards a point, around what was pressed. That one is left as it is, live, and is
 * not in the picture of the page either: what turns inside it would have the picture taken again
 * every 120 ms.
 */
export function leanAround(
  at: { x: number; y: number },
  span: number | undefined,
  keep: Element | undefined,
  above: number | undefined,
): PageLean | null {
  return leanPage(at, {
    span: span ?? Math.min(innerWidth, innerHeight),
    ...(keep === undefined ? {} : { keep, skip: (element: Element) => element === keep }),
    soft: roomOf(keep),
    ...(above === undefined ? {} : { above }),
  })
}

/** Calls `step` on the glass's frames until it returns false; returns what stops it at once. */
export function drive(core: Core, step: () => boolean): () => void {
  const loop = core.loopOf(window)
  const ticker = (): boolean => step()
  loop.request(ticker)
  return () => {
    loop.remove(ticker)
  }
}
