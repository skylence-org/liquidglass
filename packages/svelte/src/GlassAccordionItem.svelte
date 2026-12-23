<script lang="ts">
  import { untrack } from 'svelte'

  import { rootAround, shareItem } from './accordion.js'
  import type { GlassAccordionItemProps } from './composites.js'
  import { inlineStyle } from './glass.js'

  /** One item: a trigger and the content it opens. */
  let { value, disabled = false, style, children, ...rest }: GlassAccordionItemProps = $props()

  const accordion = rootAround()
  const id = $props.id()
  const name = $derived(value ?? id)
  const open = $derived(accordion?.value.includes(name) === true)
  const pills = $derived(accordion?.variant !== 'tiles')
  shareItem({
    get open() {
      return open
    },
    get disabled() {
      return disabled
    },
    trigger: `${id}-trigger`,
    panel: `${id}-panel`,
  })
  // The accordion writes the item's size as it moves: a later style of yours leaves it (`inlineStyle`).
  const firstStyle = untrack(() => style)
</script>

<div
  role={pills ? 'listitem' : undefined}
  data-glass-accordion-item=""
  data-value={name}
  data-open={open ? '' : undefined}
  data-closed={open ? undefined : ''}
  data-disabled={disabled ? '' : undefined}
  style={firstStyle}
  {...rest}
  {@attach inlineStyle(style)}
>
  <!-- What a pill shows is cut to its shape while it grows. (Not the pill itself: its glass reaches past its edge.) -->
  {#if pills}<div data-glass-accordion-clip="">{@render children?.()}</div>{:else}{@render children?.()}{/if}
</div>
