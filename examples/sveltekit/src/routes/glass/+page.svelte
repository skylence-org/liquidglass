<script lang="ts">
  import { Glass } from '@skylence-ai/liquidglass-svelte'

  import Backdrop from '#lib/Backdrop.svelte'

  let backdrop = $state<HTMLCanvasElement | null>(null)
</script>

<svelte:head><title>Glass · liquidglass</title></svelte:head>

<h1>Glass</h1>
<p class="lede">A div of glass over a painted canvas, and one tinted glass with no picture.</p>
<div class="stage">
  <Backdrop bind:ref={backdrop} />
  <Glass {backdrop} class="on-stage" style="left: 8%; top: 18%; width: 38%; height: 58%; border-radius: 32px" />
  <Glass {backdrop} class="on-stage" style="left: 56%; top: 10%; width: 28%; height: 28%; border-radius: 50%" />
  <Glass
    material="tinted"
    class="on-stage"
    style="left: 56%; top: 52%; width: 34%; height: 30%; border-radius: 24px; background-color: rgba(30, 90, 255, 0.45)"
  />
</div>
