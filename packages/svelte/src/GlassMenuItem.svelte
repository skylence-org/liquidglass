<script lang="ts">
  import { selects } from './menu.js'
  import type { GlassMenuItemProps } from './popups.js'

  /** An action. Pressed (click, Enter, Space) it says so (`onSelect`) and the menu closes. */
  let {
    value,
    disabled = false,
    destructive = false,
    onSelect,
    type = 'button',
    children,
    ref = $bindable(null),
    ...rest
  }: GlassMenuItemProps = $props()

  const chosen = selects((event) => onSelect?.(event))
</script>

<button
  data-glass-menu-item=""
  data-value={value}
  data-disabled={disabled ? '' : undefined}
  data-destructive={destructive ? '' : undefined}
  aria-disabled={disabled ? true : undefined}
  {type}
  {...rest}
  bind:this={ref}
  {@attach chosen}>{@render children?.()}</button
>
