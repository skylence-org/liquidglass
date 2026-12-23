<script lang="ts">
  import type { GlassMenuSubTriggerProps } from './popups.js'

  /** The row that opens a submenu: the pointer resting on it, or ArrowRight (ArrowLeft in right to left text). */
  let { disabled = false, type = 'button', children, ...rest }: GlassMenuSubTriggerProps = $props()
</script>

<button
  data-glass-menu-sub-trigger=""
  data-disabled={disabled ? '' : undefined}
  aria-disabled={disabled ? true : undefined}
  {type}
  {...rest}>{@render children?.()}</button
>
