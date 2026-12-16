import type { GlassMaterial, GlassOptics } from '@skylence-ai/liquidglass'
import { useRef, type ComponentPropsWithoutRef, type ReactElement, type Ref } from 'react'

import { useGlass, useRefs, type UseGlassOptions } from './use-glass.ts'

export type GlassCardProps = ComponentPropsWithoutRef<'div'> & {
  ref?: Ref<HTMLDivElement> | undefined
  /** Glass look. Default `clear`: frosts and bends the backdrop. `tinted` takes the card's own background colour. */
  material?: GlassMaterial | undefined
  /** Clear glass: how much tint covers the backdrop (0 to 1). Default 0.85 of white on a light page, 0.62 of a dark grey on a dark one; yours applies to both. */
  tint?: number | undefined
  /** Clear glass: how much the backdrop is frosted, in px like CSS `blur()` (default 3). `0` shows it sharp. */
  blur?: number | undefined
  /** Upload and redraw the backdrop on every frame, for a canvas that changes behind the card. Default false. */
  live?: boolean | undefined
  /** Fine-tuning of the glass: tint colour, lines along the rim, frost mix, bend and saturation. Merged over the card's own. */
  optics?: GlassOptics | undefined
  /** The image or canvas under the card, or a ref to it: the glass draws itself from it (the webgl2 tier). */
  backdrop?: UseGlassOptions['backdrop']
  /** The highest tier to use. */
  tier?: UseGlassOptions['tier']
}

const clamp = (v: number): number => Math.min(1, Math.max(0, v))

/**
 * A card made of glass, after Liquid Glass UI's GlassCard: a `<div>` your content sits on. Its
 * face frosts and tints whatever lies behind it (a `backdrop`), so the text stays readable, and
 * its rim pulls it towards the centre; tinted glass (`material="tinted"`) is the card's own
 * background colour, with no backdrop. It stays still under the pointer, as a card holds content:
 * a press only lights it where it lands. Its look before the glass draws, and where it cannot,
 * comes from `glass.css` (`data-glass-card`): 28 px corners unless yours, a tint and a frost in
 * CSS, and a soft drop shadow it keeps on every tier. Size and padding are yours.
 */
export function GlassCard({
  material,
  tint,
  blur,
  live,
  optics,
  backdrop,
  tier,
  style,
  ref,
  children,
  ...props
}: GlassCardProps): ReactElement {
  const element = useRef<HTMLDivElement | null>(null)
  useGlass(element, { kind: 'card', material, tint, blur, live, optics, backdrop, tier })
  // The same tint and frost in CSS, until the glass draws.
  const look: Record<`--${string}`, string> = {}
  if (tint !== undefined) {
    look['--glass-card-tint'] = `${clamp(tint) * 100}%`
    look['--glass-card-tint-dark'] = look['--glass-card-tint']
  }
  if (blur !== undefined) look['--glass-card-blur'] = `${Math.max(0, blur)}px`
  return (
    <div
      data-glass=""
      data-glass-card=""
      data-glass-material={material === 'tinted' ? 'tinted' : undefined}
      style={{ ...look, ...style }}
      {...props}
      ref={useRefs(element, ref)}
    >
      {children}
    </div>
  )
}
