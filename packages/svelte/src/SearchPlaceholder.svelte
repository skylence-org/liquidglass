<script lang="ts">
  import { SEARCH } from '@skylence-ai/liquidglass'

  /**
   * The placeholder is the field's own text (not the input's), so one too long for the field can flow through
   * it without end, as a marquee does (two copies, sliding by one), measured against the room the text has,
   * which narrows as the droplets come out.
   */
  let { text, hidden }: { text: string; hidden: boolean } = $props()

  let room = $state(0)
  let own = $state(0)
  const flow = $derived(own > room + 0.5 ? own : 0)
  const seconds = $derived(((flow + SEARCH.flowGap) / Math.max(1, SEARCH.flowSpeed)).toFixed(2))
</script>

<span
  aria-hidden="true"
  data-glass-placeholder=""
  data-glass-flowing={flow > 0 && !hidden ? '' : undefined}
  bind:clientWidth={room}
  ><span data-glass-sizer="" bind:offsetWidth={own}>{text}</span>{#if !hidden}{#if flow > 0}<span
        data-glass-marquee=""
        style:--glass-marquee-duration="{seconds}s"
        >{#each [0, 1] as half (half)}<span style:padding-inline-end="{SEARCH.flowGap}px">{text}</span>{/each}</span
      >{:else}{text}{/if}{/if}</span
>
