/*!
 * The motion below is Liquid Glass UI's GlassAccordion's (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-accordion.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/** What `createAccordion` takes and gives (accordion.ts), and the accordion's own glass. */

import type { GlassOptics } from './card.ts'
import type { GlassOptions } from './glass.ts'
import type { GlassTier } from './tier.ts'
import type { BackdropSource } from './webgl.ts'

export type AccordionVariant = 'pills' | 'tiles'
export type AccordionTempo = 'default' | 'quick'

/** An item the up and down steps can reach: its `value`, and whether it can open. */
export type AccordionEntry = { value: string; disabled: boolean }

export type GlassAccordionOptions = {
  /** `pills` (the default): pills that each open into a card. `tiles`: a block of tiles that part to let one open. */
  variant?: AccordionVariant
  /** More than one item open at a time. Default false. */
  multiple?: boolean
  /** The open item can be closed (by pressing it, and Escape on pills). `false` keeps one open. Default true. */
  collapsible?: boolean
  /** The open items: set it and the accordion is controlled (it only asks, through `onValueChange`; you answer with `setValue`). */
  value?: string[]
  /** The items open to begin with, when not controlled. */
  defaultValue?: string[]
  /** Called with the items that should be open when a press, a key or a step asks for a change. */
  onValueChange?: (value: string[]) => void
  /** Called with the items, in order, when they change. */
  onItemsChange?: (items: AccordionEntry[]) => void
  /** Tiles: whether the height goes a little past its size before it settles. Default true. */
  bounce?: boolean
  /** `quick`: a pill grows in 300 ms and shrinks in 250, tiles part and close in 250 with a subtler bounce. Default `default`. */
  tempo?: AccordionTempo
  /** The glass: how much tint covers what is behind (0 to 1). Default 0.6. */
  tint?: number
  /** The glass: how much it frosts what is behind, in px like CSS `blur()`. Default 10.25. */
  blur?: number
  /** Fine-tuning of the glass, merged over the accordion's own. */
  optics?: GlassOptics
  /** The picture under the items, for the webgl2 tier (createGlass's `backdrop`). */
  backdrop?: BackdropSource
  /** Redraw the backdrop on every frame. */
  live?: boolean
  /** The highest tier to use. */
  tier?: GlassTier
}

export type GlassAccordion = {
  /** The items open now. */
  readonly value: string[]
  /** Sets the open items, as a controlled accordion does when its owner has answered `onValueChange`. Does not call it. */
  setValue(value: string[]): void
  /** The item `offset` away from the open one that can open, if there is one. */
  neighbour(offset: -1 | 1): AccordionEntry | undefined
  /** Opens the item `offset` away from the open one, without closing the card. False when there is none. */
  step(offset: -1 | 1): boolean
  /** Asks for every item to close. False when none was open, or one has to stay (`collapsible: false`). */
  closeAll(): boolean
  /** Takes it off: listeners, observers, frames and the glass go, and the elements are left as they were. Safe to call twice. */
  destroy(): void
}

/** The accordion's own glass: Dialog's pane and every surface that opens over the page have the same values. */
export const TINT = 0.6
export const BLUR = 10.25
const OPTICS: GlassOptics = {
  borderColor: '#000000',
  borderAlpha: 0.08,
  borderWidth: 0.3,
  frostMix: 0.89,
  frostEdge: 1.15,
  saturation: 1.5,
  refraction: 1,
  bendDepth: 0.7,
  bendCurve: 12,
  dispersion: 0,
}
const DARK = { tintColor: '#000000', borderColor: '#ffffff', borderAlpha: 0.79 }

/** The optics of one accordion: its own, yours over them, and its dark glass's (a line colour or opacity of yours applies to dark glass too). */
export function opticsOf(optics: GlassOptics | undefined, tint: number): GlassOptics {
  return {
    ...OPTICS,
    ...optics,
    dark: {
      ...DARK,
      tint,
      ...(optics?.borderColor === undefined || optics.borderColor === '' ? null : { borderColor: optics.borderColor }),
      ...(optics?.borderAlpha === undefined ? null : { borderAlpha: optics.borderAlpha }),
      ...optics?.dark,
    },
  }
}

/**
 * The item `offset` away from the first open one that can open, if there is one. Items are the
 * accordion's own, in order, and every one has a value (an item without `data-value` is its index),
 * so the up and down steps reach items that were given none (Liquid Glass UI's drops them: review 21).
 */
export function neighbourOf(
  entries: readonly AccordionEntry[],
  value: readonly string[],
  offset: -1 | 1,
): AccordionEntry | undefined {
  let i = entries.findIndex((entry) => value.includes(entry.value))
  if (i === -1) return undefined
  do {
    i += offset
  } while (entries[i]?.disabled === true)
  return entries[i]
}

/** What `createGlass` is given for every item: card glass, with the accordion's own optics and your tint, frost and backdrop. */
export function glassOptions(options: GlassAccordionOptions): GlassOptions {
  const tint = options.tint ?? TINT
  return {
    kind: 'card',
    tint,
    blur: options.blur ?? BLUR,
    optics: opticsOf(options.optics, tint),
    ...(options.backdrop === undefined ? {} : { backdrop: options.backdrop }),
    ...(options.live === undefined ? {} : { live: options.live }),
    ...(options.tier === undefined ? {} : { tier: options.tier }),
  }
}
