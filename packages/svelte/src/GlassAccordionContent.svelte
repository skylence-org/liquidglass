<script lang="ts">
  import { itemAround, rootAround } from './accordion.js'
  import type { GlassAccordionContentProps } from './composites.js'

  /** The content. It is out of the page (and the tab order) while closed. A card takes focus as it opens. */
  let { children, ...rest }: GlassAccordionContentProps = $props()

  const accordion = rootAround()
  const item = itemAround()
  const open = $derived(item?.open === true)
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (a card takes focus as it opens; -1 is no tab stop) -->
<div
  id={item?.panel}
  role="region"
  aria-labelledby={item?.trigger}
  tabindex={accordion?.variant === 'tiles' ? undefined : -1}
  data-glass-accordion-panel=""
  data-open={open ? '' : undefined}
  data-closed={open ? undefined : ''}
  {...rest}
>
  <div data-glass-accordion-content="">{@render children?.()}</div>
</div>
