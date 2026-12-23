<script lang="ts">
  import { popovers } from './popup.svelte.js'
  import type { GlassPopoverTriggerProps } from './popups.js'
  import PopupTrigger from './PopupTrigger.svelte'

  /** The button the popover lies against: a GlassButton, with its props, or (`child`) your own button with the props it is given. */
  let { ref = $bindable(null), ...rest }: GlassPopoverTriggerProps = $props()

  const popup = popovers.around()
</script>

<PopupTrigger {popup} opens="dialog" bind:ref {...rest} />
