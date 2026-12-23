<script lang="ts">
  import type { GlassMenuPartProps } from './popups.js'

  /** A submenu: a GlassMenuSubTrigger and a GlassMenuSubContent, inside a menu's content. */
  let { children, ...rest }: GlassMenuPartProps = $props()
</script>

<div data-glass-menu-sub="" {...rest}>{@render children?.()}</div>
