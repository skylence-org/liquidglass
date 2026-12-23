<script lang="ts">
  import { menus } from './popup.svelte.js'
  import type { GlassMenuTriggerProps } from './popups.js'
  import PopupTrigger from './PopupTrigger.svelte'

  /** The button the menu lies against: a GlassButton, with its props, or (`child`) your own button with the props it is given. The arrow keys open it on an item. */
  let { ref = $bindable(null), ...rest }: GlassMenuTriggerProps = $props()

  const popup = menus.around()
</script>

<PopupTrigger {popup} opens="menu" bind:ref {...rest} />
