<script lang="ts">
  import type { GlassMenuPartProps } from './popups.js'

  /** Items that belong together, named by a GlassMenuLabel inside. */
  let { children, ...rest }: GlassMenuPartProps = $props()
</script>

<div data-glass-menu-group="" {...rest}>{@render children?.()}</div>
