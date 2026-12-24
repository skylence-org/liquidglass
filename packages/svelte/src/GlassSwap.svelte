<script lang="ts">
  import { createSwap } from '@skylence-ai/liquidglass'

  import { made } from './made.svelte.js'
  import type { GlassSwapProps } from './types.js'

  /**
   * A label of your own that changes inside glass, as Liquid Glass UI's GlassSwap: when what it holds becomes something
   * else, plain text comes in letter by letter, each letter out of a blur and the dark, and anything else (an icon)
   * rises in as one piece out of a soft blur. Nothing plays for what was there from the start, nor under reduced
   * motion, and a screen reader has the new text at once and whole. GlassButton and GlassButtonGroupItem do this by
   * themselves. A `<span>`: every prop goes to it.
   */
  let { ref = $bindable(null), children, ...rest }: GlassSwapProps = $props()
</script>

<span data-glass-swap="" {...rest} bind:this={ref} {@attach made({}, createSwap)}>{@render children?.()}</span>
