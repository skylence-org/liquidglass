<script lang="ts">
  import type { GlassDialogDescriptionProps } from './composites.js'

  /** Says what the title cannot (a `p`): short, in whole sentences, and only when it adds something. */
  let { children, ...rest }: GlassDialogDescriptionProps = $props()
</script>

<p data-glass-dialog-description="" {...rest}>{@render children?.()}</p>
