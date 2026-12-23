<script lang="ts">
  import { createCounter, type GlassCounter as Counter } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import { made, stable } from './made.svelte.js'
  import type { GlassCounterProps } from './types.js'

  /**
   * A number whose digits roll to their new value, each on a drum of 0 to 9, after Liquid Glass UI's
   * GlassCounter. Not glass: no renderer and no picture of the page, so it works the same with WebGL2
   * off. The number is written with Intl.NumberFormat (`locales`, `format`), is on the page before any
   * script has run, and is read out as one text; the drums are hidden from the accessibility tree.
   * Under reduced motion the new number is simply there. Everything else goes to the outer span.
   */
  let { value, follow = false, locales, format, ref = $bindable(null), ...rest }: GlassCounterProps = $props()

  const text = $derived(new Intl.NumberFormat(locales, format).format(value))
  // The drums take the place of this first text, and Svelte never writes there again.
  const first = untrack(() => text)
  // A locale is told by its name, so one made in place (`new Intl.Locale('nl')`) says the same each time.
  const options = stable(() => ({
    follow,
    locales: locales === undefined ? undefined : [locales].flat().map(String),
    format,
  }))
  let drums: Counter | null = null
  $effect(() => {
    const now = value
    drums?.show(now)
  })
</script>

<span data-glass-counter-field="" {...rest} bind:this={ref}
  ><span
    data-glass-counter=""
    aria-hidden="true"
    {@attach made(
      options(),
      (node, given) => {
        // The drums start from this number, not from what a server wrote there in another language.
        node.textContent = text
        return createCounter(node, { ...given, value })
      },
      (counter) => {
        drums = counter
      },
    )}>{first}</span
  ><span data-glass-counter-text="">{text}</span></span
>
