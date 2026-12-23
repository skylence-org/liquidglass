<script lang="ts">
  import type { GlassMenuPartProps } from './popups.js'

  /** The keys of an item, at its end (`⌘C`). */
  let { children, ...rest }: GlassMenuPartProps = $props()
</script>

<span data-glass-menu-shortcut="" {...rest}>{@render children?.()}</span>
