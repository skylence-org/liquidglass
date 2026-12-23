<script lang="ts">
  import MenuSurface from './MenuSurface.svelte'
  import type { GlassMenuContentProps } from './popups.js'

  /**
   * The dropdown menu's list, centred on its button and 12 px clear of it (`over` on the GlassDropdownMenu lies it over
   * the button instead). Its children are GlassDropdownMenuItem and GlassDropdownMenuSeparator.
   */
  let { ref = $bindable(null), ...rest }: GlassMenuContentProps = $props()
</script>

<MenuSurface dropdown bind:ref {...rest} />
