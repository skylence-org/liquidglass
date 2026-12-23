<script lang="ts">
  import { untrack } from 'svelte'

  import { choiceAround } from './button-group.js'
  import type { GlassButtonGroupItemProps } from './composites.js'
  import { inlineStyle } from './glass.js'

  /** One action of the group: a plain button that lies in the group's glass. */
  let {
    reveal,
    value,
    type = 'button',
    style,
    children,
    ref = $bindable(null),
    ...rest
  }: GlassButtonGroupItemProps = $props()

  const choice = choiceAround()
  const selection = $derived(choice?.selection ?? 'none')
  const on = $derived(value !== undefined && choice?.picked.includes(value) === true)
  // The group writes the width of the word on the item: a later style of yours leaves it (`inlineStyle`).
  const firstStyle = untrack(() => style)
</script>

<button
  {type}
  {value}
  data-glass-item=""
  data-glass-reveal={reveal === undefined ? undefined : ''}
  data-state={selection === 'none' ? undefined : on ? 'on' : 'off'}
  aria-label={reveal}
  role={selection === 'single' ? 'radio' : undefined}
  aria-checked={selection === 'single' ? on : undefined}
  aria-pressed={selection === 'multiple' ? on : undefined}
  style={firstStyle}
  {...rest}
  bind:this={ref}
  {@attach inlineStyle(style)}
  >{@render children?.()}{#if reveal !== undefined}<span data-glass-word="" aria-hidden="true"
      ><span>{reveal}</span></span
    >{/if}</button
>
