<script lang="ts">
  import { untrack } from 'svelte'

  import { glass, inlineStyle } from './glass.js'
  import { stable } from './made.svelte.js'
  import type { GlassButtonProps } from './types.js'

  /**
   * A button made of glass, after Liquid Glass UI's GlassButton: a real `<button>` (type `button`
   * unless you say otherwise) that is the glass itself, so focus, the keyboard, `disabled` and forms
   * are the browser's own. It answers the pointer and the keys (`interactive`, default true) once it
   * draws on the webgl2 tier: clear glass from a `backdrop`, tinted glass (`material="tinted"`, in
   * the button's own background colour: give it one with a class or a style) with none. Held and
   * dragged, it follows the pointer a little way, stretches along the pull and swings back when let
   * go (`pull`, default true, as theirs; a press that does not move clicks as ever). Its look before
   * that, and where that cannot draw, comes from `glass.css` (`data-glass-button`), as do its sizes;
   * your own classes override both.
   */
  let {
    size = 'md',
    icon,
    iconPosition = 'end',
    refraction,
    bevel,
    tint,
    material,
    backdrop,
    live,
    interactive = true,
    pull = true,
    tier,
    tempo,
    type = 'button',
    ref = $bindable(null),
    children,
    style,
    ...rest
  }: GlassButtonProps = $props()
  // The first style is the attribute, so the server renders it; later ones go through `inlineStyle`.
  const firstStyle = untrack(() => style)
  // (Made again only when one of these changes: a trigger's `aria-expanded` leaves its glass, which its popup grows out of.)
  const options = stable(() => ({ refraction, bevel, tint, material, backdrop, live, interactive, pull, tier }))
  const attach = $derived(glass(options()))
</script>

<button
  data-glass=""
  data-glass-button=""
  data-glass-size={size}
  data-glass-material={material === 'tinted' ? 'tinted' : undefined}
  data-glass-tempo={tempo}
  {type}
  style={firstStyle}
  {...rest}
  bind:this={ref}
  {@attach inlineStyle(style)}
  {@attach attach}
>
  {#if iconPosition === 'start'}{@render icon?.()}{/if}{@render children?.()}{#if iconPosition === 'end'}{@render icon?.()}{/if}
</button>
