<script lang="ts">
  import type { GlassMenuPartProps } from './popups.js'

  /** Names the items after it. */
  let { children, ...rest }: GlassMenuPartProps = $props()
</script>

<div data-glass-menu-label="" {...rest}>{@render children?.()}</div>
