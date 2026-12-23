<script lang="ts">
  import type { GlassPopoverDescriptionProps } from './popups.js'

  /** Says what the popover is for (a `p`). */
  let { children, ...rest }: GlassPopoverDescriptionProps = $props()
</script>

<p data-glass-popover-description="" {...rest}>{@render children?.()}</p>
