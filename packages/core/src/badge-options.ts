/*!
 * Ported from Liquid Glass UI's GlassBadge (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-badge.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/** What a badge is given (badge.ts), and the text, the variant and the visibility that follow from it. */

import type { GlassTier } from './tier.ts'

export type BadgeVariant = 'label' | 'count' | 'dot'

export type GlassBadgeOptions = {
  /** What the badge shows. Default: a `count` where there is one, else a `label` where there is one, else a `dot`. */
  variant?: BadgeVariant | undefined
  /** The text that flows through a `label` badge. */
  label?: string | undefined
  /** The number a `count` badge shows. */
  count?: number | undefined
  /** The most a `count` badge shows: over it, "99+". Default 99. */
  max?: number | undefined
  /** A `count` of 0 hides the badge (the `hidden` attribute). Default false. */
  hideZero?: boolean | undefined
  /** Loops per second at rest. Default 0.4. */
  speed?: number | undefined
  /** How much of the badge's colour covers its picture, 0 to 1. Default 0.82. */
  tint?: number | undefined
  /** The separator's colour (a CSS colour). Default: the text's. */
  dotColor?: string | undefined
  /** The badge's accessible name where its text is not enough ("3 unread messages"). */
  ariaLabel?: string | undefined
  /** Makes the badge a live region (role="status"): a count that changes is announced. */
  announce?: boolean | undefined
  /** The highest tier to use. Default webgl2. */
  tier?: GlassTier | undefined
}

/** The variant a badge with these options is. */
export function variantOf(options: GlassBadgeOptions): BadgeVariant {
  if (options.variant !== undefined) return options.variant
  if (options.count !== undefined) return 'count'
  return options.label === undefined ? 'dot' : 'label'
}

/** What a count shows: the number (whole, not below 0), or "99+" over the most. */
export function countText(count: number, max = 99): string {
  const shown = Math.max(0, Math.trunc(Number.isFinite(count) ? count : 0))
  return shown > max ? `${max}+` : String(shown)
}

/** The text of a badge: its label, its count, or nothing (a dot). */
export function badgeText(options: GlassBadgeOptions): string {
  const variant = variantOf(options)
  if (variant === 'label') return options.label ?? ''
  if (variant === 'count') return countText(options.count ?? 0, options.max)
  return ''
}

/**
 * The attributes a badge has on its element, for these options (a null is none): its role, its name and
 * whether it is hidden. A live region where it announces, an image where it is named, hidden from
 * assistive technology where it is a dot alone. A framework that renders the element writes the same.
 */
export function badgeAttributes(options: GlassBadgeOptions): [string, string | null][] {
  const named = options.ariaLabel !== undefined && options.ariaLabel !== ''
  const role = options.announce === true ? 'status' : named ? 'img' : null
  return [
    ['role', role],
    ['aria-label', named ? (options.ariaLabel ?? null) : null],
    ['aria-hidden', variantOf(options) === 'dot' && role === null ? 'true' : null],
    ['hidden', badgeHidden(options) ? '' : null],
  ]
}

/** Whether a badge with these options is hidden: a count of nothing, where that was asked. */
export function badgeHidden(options: GlassBadgeOptions): boolean {
  return variantOf(options) === 'count' && options.hideZero === true && Math.trunc(options.count ?? 0) <= 0
}
