// Vue types a runtime prop with `String as PropType<...>`: it is the documented way to give a prop a union of
// strings, and the cast is the only thing it does.
/* oxlint-disable typescript/no-unsafe-type-assertion */
import type { GlassOptics, GlassOptions, GlassTempo } from '@skylence-ai/liquidglass'
import type { PropType } from 'vue'

import type { SourceBackdrop, UseGlassOptions } from './use-glass.ts'

/** What a component takes: its own props, its events as `on…`, and what Vue gives every component. */
export type PropsOf<T extends abstract new (...args: never) => { $props: unknown }> = InstanceType<T>['$props']

export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl'

/** A prop of type `T` that stays `undefined` when it is left out (a boolean too, which Vue would make `false`). */
export const optional = <T>(type: PropType<unknown>): { type: PropType<T>; default: undefined } => ({
  type: type as PropType<T>,
  default: undefined,
})

/** A prop of type `T` that is `value` when it is left out. */
export const withDefault = <T>(type: PropType<unknown>, value: T): { type: PropType<T>; default: T } => ({
  type: type as PropType<T>,
  default: value,
})

/** An event that carries a `T`, for `emits`. */
export const carries =
  // The type is all it is for.
  // oxlint-disable-next-line typescript/no-unnecessary-type-parameters
  <T>(): ((value: T) => boolean) =>
    () =>
      true

/** A `backdrop` that is a picture (an image or canvas, or a ref to it), for the components that take no selector. */
export const sourceBackdrop = { type: Object as PropType<SourceBackdrop>, default: undefined }

/**
 * The glass options as component props. A boolean prop left out would be `false` in Vue, not
 * `undefined`: `default: undefined` keeps it for createGlass to decide.
 */
export const glassProps = {
  refraction: { type: Number, default: undefined },
  bevel: { type: Number, default: undefined },
  tint: { type: Number, default: undefined },
  material: { type: String as PropType<GlassOptions['material']>, default: undefined },
  /** The image or canvas under the glass, a ref to it, or a CSS selector: what the DOM holds behind the glass, in the closest ancestor that matches. */
  backdrop: { type: [Object, String] as PropType<UseGlassOptions['backdrop']>, default: undefined },
  live: { type: Boolean, default: undefined },
  interactive: { type: Boolean, default: undefined },
  pull: { type: Boolean, default: undefined },
  tier: { type: String as PropType<GlassOptions['tier']>, default: undefined },
}

/** What GlassCard takes of the glass options, and its own `blur` and `optics`. */
export const cardProps = {
  /** Glass look. Default `clear`: frosts and bends the backdrop. `tinted` takes the card's own background colour. */
  material: glassProps.material,
  /** Clear glass: how much tint covers the backdrop (0 to 1). Default 0.85 of white on a light page, 0.62 of a dark grey on a dark one; yours applies to both. */
  tint: glassProps.tint,
  /** Clear glass: how much the backdrop is frosted, in px like CSS `blur()` (default 3). `0` shows it sharp. */
  blur: { type: Number, default: undefined },
  /** Upload and redraw the backdrop on every frame, for a canvas that changes behind the card. Default false. */
  live: glassProps.live,
  /** Fine-tuning of the glass: tint colour, lines along the rim, frost mix, bend and saturation. Merged over the card's own. */
  optics: { type: Object as PropType<GlassOptics>, default: undefined },
  /** The image or canvas under the card, a ref to it, or a CSS selector of an ancestor whose content the glass refracts (the webgl2 tier). */
  backdrop: glassProps.backdrop,
  /** The highest tier to use. */
  tier: glassProps.tier,
}

/** What GlassButton adds to the glass options, and its defaults for `interactive` and `pull`. */
export const buttonProps = {
  ...glassProps,
  interactive: { type: Boolean, default: true },
  pull: { type: Boolean, default: true },
  /** Height 32, 40, 48 or 64 px, with its padding, gap, type and icon size. Default `md`. */
  size: { type: String as PropType<GlassButtonSize>, default: 'md' },
  /** Which side of the label the icon is on. Default `end`. */
  iconPosition: { type: String as PropType<'start' | 'end'>, default: 'end' },
  /** Its own tempo, over the page's (`setGlassTempo`): marked on the button as `data-glass-tempo`, for what changes inside it. */
  tempo: { type: String as PropType<GlassTempo>, default: undefined },
}
