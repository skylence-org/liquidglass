<script lang="ts">
  import type { GlassDialogTitleProps } from './composites.js'

  /** Names the dialog (an `h2`): what happened, in two lines at most. */
  let { children, ...rest }: GlassDialogTitleProps = $props()
</script>

<h2 data-glass-dialog-title="" {...rest}>{@render children?.()}</h2>
