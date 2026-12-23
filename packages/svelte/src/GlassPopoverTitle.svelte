<script lang="ts">
  import type { GlassPopoverTitleProps } from './popups.js'

  /** Names the popover (an `h2`). */
  let { children, ...rest }: GlassPopoverTitleProps = $props()
</script>

<h2 data-glass-popover-title="" {...rest}>{@render children?.()}</h2>
