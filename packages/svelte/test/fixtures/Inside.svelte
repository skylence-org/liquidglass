<script lang="ts">
  import type { Component, Snippet } from 'svelte'

  /** A component inside an element (a form, a label), with something after it. */
  let {
    tag,
    component: Inner,
    props,
    children,
  }: { tag: string; component: Component<any, any, any>; props: Record<string, unknown>; children?: Snippet } = $props()
</script>

<svelte:element this={tag}><Inner {...props} />{@render children?.()}</svelte:element>
