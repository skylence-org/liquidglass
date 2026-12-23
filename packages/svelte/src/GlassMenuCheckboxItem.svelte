<script lang="ts">
  import { untrack } from 'svelte'

  import { answered, selects } from './menu.js'
  import { menus } from './popup.svelte.js'
  import type { GlassMenuCheckboxItemProps } from './popups.js'

  /** A choice that is on or off. Pressed it flips and the menu stays open (`preventDefault()` in `onSelect` leaves it). */
  let {
    value,
    disabled = false,
    checked = $bindable(),
    defaultChecked = false,
    onCheckedChange,
    onSelect,
    type = 'button',
    children,
    ref = $bindable(null),
    ...rest
  }: GlassMenuCheckboxItemProps = $props()

  const menu = menus.around()
  const start = untrack(() => defaultChecked)
  const on = $derived(checked ?? start)
  const chosen = selects((event) => {
    answered(event, menu, onSelect, () => {
      const next = !on
      checked = next
      onCheckedChange?.(next)
    })
  })
</script>

<!-- (The core gives it the role aria-checked belongs to.) -->
<!-- svelte-ignore a11y_role_supports_aria_props_implicit -->
<button
  data-glass-menu-checkbox-item=""
  data-value={value}
  data-disabled={disabled ? '' : undefined}
  data-state={on ? 'checked' : 'unchecked'}
  aria-checked={on}
  aria-disabled={disabled ? true : undefined}
  {type}
  {...rest}
  bind:this={ref}
  {@attach chosen}>{@render children?.()}</button
>
