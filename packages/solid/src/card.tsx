import { mergeProps, splitProps, type ComponentProps, type JSX } from 'solid-js'

import { useGlass, type UseGlassOptions } from './use-glass.ts'

export type GlassCardProps = ComponentProps<'div'> &
  Pick<UseGlassOptions, 'material' | 'tint' | 'blur' | 'live' | 'optics' | 'backdrop' | 'tier'>

const cardKeys = ['material', 'tint', 'blur', 'live', 'optics', 'backdrop', 'tier'] as const

const clamp = (v: number): number => Math.min(1, Math.max(0, v))

/** The card's tint and frost as CSS, until the glass draws, under the style the caller gave. */
function styled(
  tint: number | undefined,
  blur: number | undefined,
  style: ComponentProps<'div'>['style'],
): ComponentProps<'div'>['style'] {
  const look: Record<string, string> = {}
  if (tint !== undefined) {
    look['--glass-card-tint'] = `${clamp(tint) * 100}%`
    look['--glass-card-tint-dark'] = look['--glass-card-tint']
  }
  if (blur !== undefined) look['--glass-card-blur'] = `${Math.max(0, blur)}px`
  if (Object.keys(look).length === 0) return style
  if (typeof style === 'string') {
    return [...Object.entries(look).map(([name, value]) => `${name}:${value}`), style].join(';')
  }
  return { ...look, ...style }
}

/**
 * A card made of glass, after Liquid Glass UI's GlassCard: a `<div>` your content sits on. Its
 * face frosts and tints whatever lies behind it (a `backdrop`), so the text stays readable, and
 * its rim pulls it towards the centre; tinted glass (`material="tinted"`) is the card's own
 * background colour, with no backdrop. It stays still under the pointer, as a card holds content:
 * a press only lights it where it lands. Its look before the glass draws, and where it cannot,
 * comes from `glass.css` (`data-glass-card`): 28 px corners unless yours, a tint and a frost in
 * CSS, and a soft drop shadow it keeps on every tier. Size and padding are yours.
 */
export function GlassCard(props: GlassCardProps): JSX.Element {
  // The null after the children, in the JSX below, makes Solid insert them before a marker, as in Glass: a lone child
  // is put in place through the div's first child, which once the glass has drawn is its canvas.
  const [options, local, rest] = splitProps(props, cardKeys, ['ref', 'children', 'style'])
  let element: HTMLDivElement | undefined
  useGlass(() => element, mergeProps(options, { kind: 'card' } as const))
  // A spread, not `style={...}`: with nothing to put in it the server writes no style attribute, as React's does not.
  const look = (): { style?: ComponentProps<'div'>['style'] } => {
    const style = styled(options.tint, options.blur, local.style)
    return style === undefined ? {} : { style }
  }
  return (
    <div
      data-glass=""
      data-glass-card=""
      data-glass-material={options.material === 'tinted' ? 'tinted' : undefined}
      {...look()}
      {...rest}
      ref={(node) => {
        element = node
        if (typeof local.ref === 'function') local.ref(node)
      }}
    >
      {local.children}
      {null}
    </div>
  )
}
