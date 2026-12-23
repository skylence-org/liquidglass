<script lang="ts">
  import type { Snippet } from 'svelte'

  /** What a prop that takes text or a snippet holds. */
  let { content }: { content: string | Snippet } = $props()
</script>

{#if typeof content === 'function'}{@render content()}{:else}{content}{/if}
