/*!
 * The glass of a surface on its way out of its button: lensFor and CARD in glass-popup.tsx of Liquid Glass UI
 * (github.com/bilalgursen/liquid-glass, 1517fee). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * What the glass shader is given while a popup grows out of its button: one shape, whose glass goes from the button's
 * (clear, lit, with its own shadow) to the popup's card (frosted, unlit). look.ts knows only that a look may bring a
 * `GrownLook`, and calls its `write` last, so that none of this is in an app that has a button and no popup.
 */

import type { CardLook } from './card-look.ts'
import { AROUND_SCALE, aroundHeight, aroundWidth, reachOf, roomTop, roomX } from './look-room.ts'
import type { LookInput, Put, Rgb } from './look.ts'

const mix = (a: number, b: number, t: number): number => a + (b - a) * t
export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** The glass `by` (0 to 1) of the way from the button's to the card's. */
export function glassBetween(button: { color: Rgb; tint: number }, card: CardLook, by: number): CardLook {
  const line = (l: CardLook['border']): CardLook['border'] =>
    l === null || by === 0 ? null : { ...l, alpha: l.alpha * by }
  return {
    ...card,
    color: mixRgb(button.color, card.color, by),
    tint: mix(button.tint, card.tint, by),
    blur: card.blur * by,
    border: line(card.border),
    outline: line(card.outline),
    saturation: mix(1, card.saturation, by),
    bendCurve: mix(1.6, card.bendCurve, by),
    bendDepth: mix(1, card.bendDepth, by),
    dispersion: mix(0.12, card.dispersion, by),
  }
}

/** The shape and its light, over what look.ts has written for a card. */
export function writeGrown(input: LookInput, put: Put, unit: number): void {
  const { grown, pose } = input
  if (grown === undefined || pose === undefined) return
  const [hx, hy] = pose.half
  put(
    'uCenter',
    (roomX(input) + input.width / 2 + grown.x) / unit,
    (roomTop(input) + input.height / 2 + grown.y) / unit,
  )
  const radius = Math.max(0, Math.min(grown.radius, hx - 0.5, hy - 0.5) / unit)
  put('uRadius', radius)
  put('uFieldRadius', radius)
  put('uCorners', radius, radius, radius, radius)
  put('uFieldCorners', radius, radius, radius, radius)
  put('uBand', 0)
  // (A share of the window would bend a small shape out of itself.)
  put('uRadial', 0, 0)
  const { light, at } = grown
  put('uRim', 0.55 * light)
  put('uCaustic', 0.08 * light)
  put('uInner', 0.1 * light)
  put('uTopRefl', 0.3 * light)
  put('uTopBase', 0.02 * light)
  put('uFresnel', 0.02 * light)
  put('uShadow', 0.12 * mix(0.55, 1, at) * light)
  put('uShadowSoft', 34 * mix(0.6, 1, at) * Math.max(0.05, input.shadow?.softness ?? 1))
  put('uShadowOffset', 22 * mix(0.5, 1, at) * Math.max(0, input.shadow?.offset ?? 1))
  if (grown.mirrors) mirror(input, light, put, unit)
}

/** The same with a second body melted into it (`blob`), in the card's glass, and the light of a press past its edge. */
export function writeBlob(input: LookInput, put: Put, unit: number): void {
  writeGrown(input, put, unit)
  const { blob, halo = 0, spares = false } = input.grown ?? {}
  const around = blob === undefined ? 1 : 2
  put('uGlowHalo', halo > 0 ? around : 0, halo)
  put('uGlowBlob', spares ? 0 : 1)
  if (blob === undefined) return
  const { x, y, hx, hy, r, soft, neck, fade, glass } = blob
  const { color, border } = glass
  put('uBlob', x / unit, y / unit, hx / unit, hy / unit)
  put('uBlobShape', r / unit, soft / unit)
  put('uBlobNeck', 0, neck / unit)
  put('uBlobFade', fade[0], fade[1])
  put('uBlobMat', glass.tint, glass.blur / unit, glass.bendCurve, 0.35 * glass.bendDepth)
  put('uBlobLine', (border?.width ?? 0) / unit, border?.alpha ?? 0, 1, border?.color[0] ?? 1)
  put('uBlobLook', color[0], color[1], color[2], glass.saturation)
  put('uFrostEdge', glass.frostEdge)
}

/** What the rim shows of the page around it, going out with the light (look.ts's `mirror`, for a shape that is a card already). */
function mirror(input: LookInput, light: number, put: Put, unit: number): void {
  const [hx, hy] = input.pose!.half
  const reach = reachOf(input.grown!.height)
  const clear = Math.min(1, Math.max(0, (1 - (input.card?.tint ?? 0)) / 0.4))
  const seen = light * clear
  put('uMirror', seen, 0.7 * seen, (0.58 * Math.max(1, Math.min(hx, hy, reach))) / unit, 0.65)
  put('uSoft', reach / unit)
  put('uBounce', 0.6, clear)
  // (The picture was taken as far round the canvas as the glass it lies on is given: canvas.ts, regionsOf.)
  const taken = reachOf(input.height)
  const { x, y, width, height } = input.around ?? {
    x: -taken,
    y: -taken,
    width: aroundWidth(input, taken) / AROUND_SCALE,
    height: aroundHeight(input, taken) / AROUND_SCALE,
  }
  put('uAroundBox', x / unit, y / unit, width / unit, height / unit)
  put('uAroundScale', AROUND_SCALE * unit)
  put('uReach', reach / unit)
}
