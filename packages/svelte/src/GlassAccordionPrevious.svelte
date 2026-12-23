<script lang="ts">
  import { neighbourOf } from '@skylence-ai/liquidglass'

  import { rootAround } from './accordion.js'
  import AccordionControl from './AccordionControl.svelte'
  import type { GlassAccordionControlProps } from './composites.js'

  /** Opens the item above the open one, without closing the card. Dimmed when there is none. */
  let { ref = $bindable(null), ...rest }: GlassAccordionControlProps = $props()

  const accordion = rootAround()
</script>

<AccordionControl
  label="Previous"
  path="m18 15-6-6-6 6"
  dimmed={accordion === undefined || neighbourOf(accordion.entries, accordion.value, -1) === undefined}
  press={() => accordion?.step(-1)}
  bind:ref
  {...rest}
/>
