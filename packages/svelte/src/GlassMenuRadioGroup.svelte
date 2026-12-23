<script lang="ts">
  import { untrack } from 'svelte'

  import { shareRadio } from './menu.js'
  import type { GlassMenuRadioGroupProps } from './popups.js'

  /** Radio items of which one is chosen. */
  let {
    value = $bindable(),
    defaultValue,
    onValueChange,
    children,
    ...rest
  }: GlassMenuRadioGroupProps = $props()

  const start = untrack(() => defaultValue)
  shareRadio({
    get value() {
      return value ?? start
    },
    change(next) {
      value = next
      onValueChange?.(next)
    },
  })
</script>

<div data-glass-menu-radio-group="" {...rest}>{@render children?.()}</div>
