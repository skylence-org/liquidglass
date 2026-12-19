/*!
 * The numbers of Liquid Glass UI's GlassInput (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-input.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

import type { FieldOptics } from './field-look.ts'

export type InputSize = 'sm' | 'md' | 'lg'

/** The field's height in CSS px. glass.css sets it from `data-glass-size`. */
export const HEIGHTS: Record<InputSize, number> = { sm: 32, md: 40, lg: 48 }

/** How much of the glass's own colour covers the backdrop, and how much the backdrop is frosted (px): Search's, as theirs. */
export const DEFAULTS = { tint: 0.74, blur: 3.5 }

/**
 * Search's field glass: button glass with a frosted face that takes a quarter of the kit's light,
 * a hairline of dark on its very edge, vivid colour through it and Card's shadow. The values of
 * OPTICS in their glass-search.tsx and glass-input.tsx, so a field and a search field side by side
 * are one material.
 */
export const OPTICS: FieldOptics = {
  outlineColor: '#000000',
  outlineAlpha: 0.13,
  outlineWidth: 0.85,
  inner: 0.25,
  reflection: 0.25,
  caustic: 0.25,
  rim: 0.75,
  mirror: 0.25,
  saturation: 2,
  shadow: 1.74,
  shadowSoftness: 4.17,
  shadowOffset: 1.82,
  shadowFlush: true,
}

/**
 * The shake of a value that fails its check: these steps of `translateX` (px) in this long (ms),
 * each step on this curve (motion's easeIn). Lué Studio's numbers, as theirs (INPUT_SHAKE).
 */
export const SHAKE: { x: readonly number[]; ms: number; ease: string } = {
  x: [0, -2, 2, -2, 2, 0],
  ms: 200,
  ease: 'cubic-bezier(.42,0,1,1)',
}

/**
 * The error pill (GlassInputError): it comes in from `from` on a spring (motion's `bounce` and
 * `visualDuration`), stays `hideAfter` ms, and goes to `leave` in `leave.ms` on `leave.ease`
 * (motion's easeOut). Lué Studio's numbers, as theirs (INPUT_ERROR).
 */
export const ERROR: {
  from: { y: number; scale: number; blur: number }
  spring: { bounce: number; visualDuration: number }
  hideAfter: number
  leave: { y: number; scale: number; blur: number; ms: number; ease: string }
} = {
  from: { y: 20, scale: 0.9, blur: 4 },
  spring: { bounce: 0.2, visualDuration: 0.2 },
  hideAfter: 2000,
  leave: { y: -20, scale: 1.4, blur: 12, ms: 300, ease: 'cubic-bezier(0,0,.58,1)' },
}
