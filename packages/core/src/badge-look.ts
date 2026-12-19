/*!
 * Ported from Liquid Glass UI's GlassBadge and engine (github.com/bilalgursen/liquid-glass, ce60ac1).
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What the glass shader is given for badge glass (look.ts, LookInput.badge): the lens their
 * GlassBadge hands the engine. The badge is a small pill whose picture (backdrop) it paints itself
 * (badge.ts): the tint over the surface and the text that flows through it. The glass bends that
 * picture at its rim (22 of 80 design units, magnified 10%, split 12% into colours), frosts nothing
 * and tints nothing of its own, mirrors nothing of its surroundings (their badge does, below a tint
 * of 0.6, from a picture of the page; this one has none), and casts a faint shadow. Its design
 * height is 80 units (a button's is 120), so one unit is 22/80 px on a 22 px badge.
 */

import type { Put, Room, Rgb } from './look.ts'

/** A badge is designed 80 units tall (their OPTION_UNITS). */
export const BADGE_DESIGN_HEIGHT = 80
/** Their optics scale: OPTION_UNITS × 1.35 / 120. */
const OPTICS = (BADGE_DESIGN_HEIGHT * 1.35) / 120

/** The room their badge's canvas keeps around it, in CSS px: 6 beside, 8 above, 0.9 of its height and 6 below. */
export function badgeRoomOf(height: number): Room {
  return { x: 6, top: 8, bottom: Math.round(height * 0.9 + 6) }
}

/** The lens of badge glass: it bends the picture the badge paints, and does not tint or frost it. */
export function putBadge(put: Put, surface: Rgb): void {
  put('uTextured', 1)
  put('uRefract', 22 * OPTICS)
  put('uMag', 0.1)
  put('uDisp', 0.12)
  put('uBlurCenter', 0)
  put('uBlurEdge', 2.2)
  put('uFrost', 0)
  put('uColor', surface[0], surface[1], surface[2])
  put('uBorder', surface[0], surface[1], surface[2])
  put('uBorderWidth', 0)
  put('uOutline', surface[0], surface[1], surface[2], 0)
  put('uBlobLook', surface[0], surface[1], surface[2], 1)
}

/** Its drop shadow: 0.1 deep, 30 soft and 12 down, in their optics' scale. */
export function putBadgeLight(put: Put): void {
  put('uShadow', 0.1)
  put('uShadowSoft', 30 * OPTICS)
  put('uShadowOffset', 12 * OPTICS)
}

/** What it mirrors of its surroundings: nothing is read (no picture of them), as tinted glass. */
export function putBadgeMirror(put: Put, deep: number): void {
  put('uMirror', 1, 0.7, deep, 0.65)
  put('uSoft', 0)
  put('uSeen', 0.25, 0.35, 0.4, 1.8)
  put('uBounce', 0.6, 1)
  put('uFall', 1)
  put('uUnder', 0.08, 0.24)
  put('uAroundBox', 0, 0, 1, 1)
  put('uAroundScale', 1)
  put('uReach', 0)
}
