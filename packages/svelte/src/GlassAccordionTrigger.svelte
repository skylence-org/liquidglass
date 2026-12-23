<script lang="ts">
  import { itemAround, rootAround } from './accordion.js'
  import type { GlassAccordionTriggerProps } from './composites.js'

  /**
   * The label: a button in a heading (an `h3`) that opens its item. A pill's carries a plus, and goes
   * while its card is open; a tile's carries an arrow that turns over, and closes the tile too.
   */
  let { children, ...rest }: GlassAccordionTriggerProps = $props()

  const accordion = rootAround()
  const item = itemAround()
  const tiles = $derived(accordion?.variant === 'tiles')
</script>

<h3 data-glass-accordion-heading=""
  ><button
    type="button"
    id={item?.trigger}
    aria-controls={item?.panel}
    aria-expanded={item?.open === true}
    disabled={item?.disabled === true}
    data-glass-accordion-trigger=""
    {...rest}
    >{#if !tiles}<svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.5"
        data-glass-accordion-icon=""><circle cx="12" cy="12" r="10" /><path d="M8 12h8M12 8v8" /></svg
      >{/if}{@render children?.()}{#if tiles}<svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="2"
        data-glass-accordion-chevron=""><path d="m6 9 6 6 6-6" /></svg
      >{/if}</button
  ></h3
>
