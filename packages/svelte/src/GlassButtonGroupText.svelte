<script lang="ts">
  import type { GlassButtonGroupTextProps } from './composites.js'

  /** Text that is not a button: a unit, a count, a label for the items next to it. */
  let { children, ...rest }: GlassButtonGroupTextProps = $props()
</script>

<span data-glass-text="" {...rest}>{@render children?.()}</span>
