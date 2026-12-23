<script lang="ts">
  import { answered, radioAround, selects } from './menu.js'
  import { menus } from './popup.svelte.js'
  import type { GlassMenuRadioItemProps } from './popups.js'

  /** One choice of a radio group: pressed it is the group's value, and the menu stays open. */
  let {
    value,
    disabled = false,
    onSelect,
    type = 'button',
    children,
    ref = $bindable(null),
    ...rest
  }: GlassMenuRadioItemProps = $props()

  const group = radioAround()
  const menu = menus.around()
  const on = $derived(group.value === value)
  const chosen = selects((event) => {
    answered(event, menu, onSelect, () => {
      group.change(value)
    })
  })
</script>

<!-- (The core gives it the role aria-checked belongs to.) -->
<!-- svelte-ignore a11y_role_supports_aria_props_implicit -->
<button
  data-glass-menu-radio-item=""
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
