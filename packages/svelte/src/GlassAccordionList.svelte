<script lang="ts">
  import type { GlassAccordionListProps } from './composites.js'

  /** The pills, one under the other, each as wide as its own label. (The tiles need no list.) */
  let { children, ...rest }: GlassAccordionListProps = $props()
</script>

<div role="list" data-glass-accordion-list="" {...rest}>{@render children?.()}</div>
