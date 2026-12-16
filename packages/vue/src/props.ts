// Vue types a runtime prop with `String as PropType<...>`: it is the documented way to give a prop a union of
// strings, and the cast is the only thing it does.
/* oxlint-disable typescript/no-unsafe-type-assertion */
import type { GlassOptions } from '@skylence-ai/liquidglass'
import type { PropType } from 'vue'

import type { UseGlassOptions } from './use-glass.ts'

export type GlassButtonSize = 'sm' | 'md' | 'lg' | 'xl'

/**
 * The glass options as component props. A boolean prop left out would be `false` in Vue, not
 * `undefined`: `default: undefined` keeps it for createGlass to decide.
 */
export const glassProps = {
  refraction: { type: Number, default: undefined },
  bevel: { type: Number, default: undefined },
  tint: { type: Number, default: undefined },
  material: { type: String as PropType<GlassOptions['material']>, default: undefined },
  backdrop: { type: Object as PropType<UseGlassOptions['backdrop']>, default: undefined },
  live: { type: Boolean, default: undefined },
  interactive: { type: Boolean, default: undefined },
  pull: { type: Boolean, default: undefined },
  tier: { type: String as PropType<GlassOptions['tier']>, default: undefined },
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
}
