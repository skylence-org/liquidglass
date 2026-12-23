<script lang="ts">
  import { rootAround } from './accordion.js'
  import AccordionControl from './AccordionControl.svelte'
  import type { GlassAccordionControlProps } from './composites.js'

  /** Closes the open card, and focus returns to its pill. */
  let { ref = $bindable(null), ...rest }: GlassAccordionControlProps = $props()

  const accordion = rootAround()
</script>

<AccordionControl
  label="Close"
  path="M18 6 6 18M6 6l12 12"
  press={(button) => {
    // (Safari does not focus a button it is pressed with: focus goes back to the pill from here.)
    button.focus({ preventScroll: true })
    accordion?.close()
  }}
  bind:ref
  {...rest}
/>
