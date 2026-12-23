<script lang="ts">
  import { GlassButton } from '@skylence-ai/liquidglass-svelte'

  import Backdrop from '#lib/Backdrop.svelte'

  const sizes = ['sm', 'md', 'lg', 'xl'] as const
  let backdrop = $state<HTMLCanvasElement | null>(null)
</script>

<svelte:head><title>Button · liquidglass</title></svelte:head>

<h1>Button</h1>
<p class="lede">GlassButton in its four sizes over the canvas, and a tinted one.</p>
<div class="stage">
  <Backdrop bind:ref={backdrop} />
  <div class="row">
    {#each sizes as size (size)}
      <GlassButton {size} {backdrop}>{size}</GlassButton>
    {/each}
    <GlassButton material="tinted" style="background-color: #3b82f6; color: #fff">tinted</GlassButton>
  </div>
</div>
