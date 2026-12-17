<script lang="ts">
  import { untrack } from 'svelte'

  import { glass, inlineStyle, opticsKey, opticsOfKey } from './glass.js'
  import type { GlassCardProps } from './types.js'

  /**
   * A card made of glass, after Liquid Glass UI's GlassCard: a `<div>` your content sits on. Its
   * face frosts and tints whatever lies behind it (a `backdrop`), so the text stays readable, and
   * its rim pulls it towards the centre; tinted glass (`material="tinted"`) is the card's own
   * background colour, with no backdrop. It stays still under the pointer, as a card holds content:
   * a press only lights it where it lands. Its look before the glass draws, and where it cannot,
   * comes from `glass.css` (`data-glass-card`): 28 px corners unless yours, a tint and a frost in
   * CSS, and a soft drop shadow it keeps on every tier. Size and padding are yours.
   */
  let {
    material,
    tint,
    blur,
    live,
    optics,
    backdrop,
    tier,
    ref = $bindable(null),
    children,
    style,
    ...rest
  }: GlassCardProps = $props()
  // Optics written in place are a new object on every render: the glass is made again only when they change.
  const shown = $derived(opticsKey(optics))
  // The same tint and frost in CSS, until the glass draws, then the style of yours.
  const look = $derived.by(() => {
    const declarations: string[] = []
    if (tint !== undefined) {
      const cover = `${Math.min(1, Math.max(0, tint)) * 100}%`
      declarations.push(`--glass-card-tint:${cover}`, `--glass-card-tint-dark:${cover}`)
    }
    if (blur !== undefined) declarations.push(`--glass-card-blur:${Math.max(0, blur)}px`)
    if (style !== undefined && style !== null && style !== '') declarations.push(style)
    return declarations.join(';')
  })
  // The first style is the attribute, so the server renders it; later ones go through `inlineStyle`.
  const firstStyle = untrack(() => (look === '' ? undefined : look))
</script>

<div
  data-glass=""
  data-glass-card=""
  data-glass-material={material === 'tinted' ? 'tinted' : undefined}
  style={firstStyle}
  {...rest}
  bind:this={ref}
  {@attach inlineStyle(look)}
  {@attach glass({ material, tint, blur, live, optics: opticsOfKey(shown), backdrop, tier, kind: 'card' })}
>
  {@render children?.()}
</div>
