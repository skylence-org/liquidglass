<script lang="ts">
  import { untrack } from 'svelte'

  import { glass, inlineStyle } from './glass.js'
  import type { GlassProps } from './types.js'

  /**
   * A div of glass. The material comes from `@skylence-ai/liquidglass-svelte/glass.css` (import it once);
   * this adds refraction where the browser draws it. That happens after mount, so the server and the
   * client render the same markup: `data-glass` only, never a tier.
   */
  let {
    refraction,
    bevel,
    tint,
    material,
    backdrop,
    live,
    interactive,
    pull,
    tier,
    ref = $bindable(null),
    children,
    style,
    ...rest
  }: GlassProps = $props()
  // The first style is the attribute, so the server renders it; later ones go through `inlineStyle`.
  const firstStyle = untrack(() => style)
</script>

<div
  data-glass=""
  data-glass-material={material === 'tinted' ? 'tinted' : undefined}
  style={firstStyle}
  {...rest}
  bind:this={ref}
  {@attach inlineStyle(style)}
  {@attach glass({ refraction, bevel, tint, material, backdrop, live, interactive, pull, tier })}
>
  {@render children?.()}
</div>
