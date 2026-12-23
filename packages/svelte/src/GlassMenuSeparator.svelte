<script lang="ts">
  import type { GlassMenuPartProps } from './popups.js'

  /** A line between items. */
  let { children, ...rest }: GlassMenuPartProps = $props()
</script>

<div data-glass-menu-separator="" {...rest}>{@render children?.()}</div>
