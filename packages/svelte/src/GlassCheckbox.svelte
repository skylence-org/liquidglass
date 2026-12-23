<script lang="ts">
  import { createCheckbox } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'
  import type { ChangeEventHandler } from 'svelte/elements'

  import { keep } from './field.svelte.js'
  import { inlineStyle, withLook } from './glass.js'
  import { made, stable } from './made.svelte.js'
  import type { GlassCheckboxProps } from './types.js'

  /**
   * A checkbox made of glass, after Liquid Glass UI's Checkbox: a real `<input type="checkbox">`
   * covering its box, so focus, Space, labels (`id` and a `<label for>`, or a label around it), forms
   * (`name`, `value`) and the accessibility tree are the browser's. Use it bound (`bind:checked`) or on
   * its own (`defaultChecked`), with `onCheckedChange` to hear of a change. The box is drawn by the
   * glass once it can (WebGL2); before that, and where it cannot, by `glass.css`
   * (`data-glass-checkbox`). `class` and `style` go to the box, everything else to the input.
   */
  let {
    checked = $bindable(),
    defaultChecked,
    size = 'md',
    shape = 'rounded',
    color,
    swell,
    pressSpeed,
    pressBounce,
    tier,
    class: className,
    style,
    onchange,
    onCheckedChange,
    ref = $bindable(null),
    ...rest
  }: GlassCheckboxProps = $props()

  const options = stable(() => ({ size, shape, color, swell, pressSpeed, pressBounce, tier }))
  const settle = keep(
    () => ref,
    () => checked,
  )
  const changed: ChangeEventHandler<HTMLInputElement> = (event) => {
    const next = event.currentTarget.checked
    onchange?.(event)
    checked = next
    onCheckedChange?.(next)
    void settle()
  }
  // The attribute is what it starts as, and what a form reset goes back to.
  const first = untrack(() => checked ?? defaultChecked)
  // The css tier draws the box in the colour the glass does, from the first paint.
  const look = $derived(withLook(style, { '--glass-checkbox-color': color }))
  // The first style is the attribute, so the server renders it; later ones go through `inlineStyle`.
  const firstLook = untrack(() => look)
</script>

<!-- The style after the glass: a glass that goes puts back the colour it found. -->
<span
  data-glass-checkbox=""
  data-glass-size={size}
  data-glass-shape={shape}
  class={className}
  style={firstLook}
  {@attach made(options(), createCheckbox)}
  {@attach inlineStyle(look)}
  ><input type="checkbox" {...rest} defaultChecked={first} onchange={changed} bind:this={ref} /></span
>
