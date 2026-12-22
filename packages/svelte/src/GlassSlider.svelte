<script lang="ts">
  import { createCounter, createSlider, type GlassCounter } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'
  import type { FormEventHandler } from 'svelte/elements'

  import Content from './Content.svelte'
  import { keep } from './field.svelte.js'
  import { inlineStyle, withLook } from './glass.js'
  import { made, stable } from './made.svelte.js'
  import type { GlassSliderProps } from './types.js'

  /**
   * A slider made of glass, after Liquid Glass UI's RangeSlider: a real `<input type="range">` inside
   * its track, so focus, the keys, labels, forms (`name`), `min`, `max`, `step` and the accessibility
   * tree are the browser's. Use it bound (`bind:value`) or on its own (`defaultValue`), with
   * `onValueChange` to hear of a change. With `label` or `showValue`, their row above the track: the
   * label, and the value on rolling drums. The track is drawn by the glass once it can (WebGL2);
   * before that, and where it cannot, by `glass.css` (`data-glass-slider`). `class` and `style` go to
   * the slider, everything else to the input.
   */
  let {
    value = $bindable(),
    defaultValue,
    label,
    showValue = false,
    size = 'md',
    color,
    restFrost,
    lensScale,
    refraction,
    pressSpeed,
    pressBounce,
    tier,
    class: className,
    style,
    id,
    oninput,
    onValueChange,
    ref = $bindable(null),
    ...rest
  }: GlassSliderProps = $props()

  const own = $props.id()
  const options = stable(() => ({ size, color, restFrost, lensScale, refraction, pressSpeed, pressBounce, tier }))

  let drums: GlassCounter | null = null
  /** The value on its drums: what the input shows now. */
  const show = (): void => {
    if (ref) drums?.set(ref.value, ref.valueAsNumber)
  }
  const settle = keep(
    () => ref,
    () => value,
  )
  // After `keep`: the drums show what is in the input once a new value, or a new range, has been.
  $effect(() => {
    void [value, rest.min, rest.max, rest.step]
    show()
  })
  const changed: FormEventHandler<HTMLInputElement> = async (event) => {
    const next = event.currentTarget.valueAsNumber
    oninput?.(event)
    show()
    value = next
    onValueChange?.(next)
    await settle()
    show()
  }
  // The attribute is what it starts at. The drums take the place of its text, and Svelte never writes there again.
  const first = untrack(() => value ?? defaultValue)
  const text = first === undefined ? '' : String(first)
  // The css tier fills the track in the colour the glass does, from the first paint.
  const look = $derived(withLook(undefined, { '--glass-slider-color': color }))
  // The first style is the attribute, so the server renders it; later ones go through `inlineStyle`.
  const firstLook = untrack(() => look)
</script>

<div data-glass-slider-field="" class={className} {style}>
  {#if label !== undefined || showValue}
    <div data-glass-slider-head="">
      {#if label !== undefined}<label for={id ?? own}><Content content={label} /></label>{/if}{#if showValue}<span
          data-glass-slider-value=""
          aria-hidden="true"
          {@attach made({ follow: true }, createCounter, (counter) => {
            drums = counter
            show()
          })}>{text}</span
        >{/if}
    </div>
  {/if}<span
    data-glass-slider=""
    data-glass-size={size}
    style={firstLook}
    {@attach made(options(), createSlider)}
    {@attach inlineStyle(look)}
    ><input
      type="range"
      {...rest}
      id={id ?? own}
      defaultValue={first}
      oninput={changed}
      bind:this={ref}
    /></span
  >
</div>
