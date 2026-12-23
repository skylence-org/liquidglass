<script lang="ts">
  import type { GlassDialogFooterProps } from './composites.js'

  /**
   * The answers, at the end of the pane, no more than three. Write them in the order of a row: Cancel first, the main
   * action last. One or two sit side by side, one width each, the main one trailing; two that do not fit, or three, stack,
   * the main one on top and Cancel at the bottom.
   */
  let { stack, children, ...rest }: GlassDialogFooterProps = $props()
</script>

<div data-glass-dialog-footer="" data-stack={stack === undefined ? undefined : String(stack)} {...rest}
  >{@render children?.()}</div
>
