<script lang="ts">
  import type { GlassDialogIconProps } from './composites.js'

  /** An icon over the title, at its leading edge, as a Mac shows the app's icon in an alert. */
  let { children, ...rest }: GlassDialogIconProps = $props()
</script>

<div aria-hidden="true" data-glass-dialog-icon="" {...rest}>{@render children?.()}</div>
