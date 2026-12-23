<script lang="ts">
  import MenuSurface from './MenuSurface.svelte'
  import type { GlassMenuContentProps } from './popups.js'

  /**
   * The menu itself: a list of items placed against its trigger, 11rem wide at least, never a scroll box itself (the
   * glass is drawn a little past its edge). It is rendered shut and shown by the browser (the top layer) when the menu
   * opens.
   */
  let { ref = $bindable(null), ...rest }: GlassMenuContentProps = $props()
</script>

<MenuSurface bind:ref {...rest} />
