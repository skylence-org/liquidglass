<script lang="ts">
  import { popovers } from './popup.svelte.js'
  import type { GlassPopoverCloseProps } from './popups.js'

  /** A button that closes the popover; `onclick` runs first (`preventDefault()` keeps it open). */
  let { variant = 'quiet', onclick, type = 'button', children, ...rest }: GlassPopoverCloseProps = $props()

  const popover = popovers.around()
  const pressed: typeof onclick = (event) => {
    onclick?.(event)
    if (!event.defaultPrevented) popover.dismiss({ reason: 'close' })
  }
</script>

<!-- (Held: the core leaves this part to its owner.) -->
<button
  data-glass-popover-close=""
  data-glass-popover-hold=""
  data-variant={variant}
  {type}
  {...rest}
  onclick={pressed}>{@render children?.()}</button
>
