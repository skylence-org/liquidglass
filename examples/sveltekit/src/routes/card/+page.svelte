<script lang="ts">
  import { GlassCard } from '@skylence-ai/liquidglass-svelte'

  import Backdrop from '#lib/Backdrop.svelte'

  let backdrop = $state<HTMLCanvasElement | null>(null)
</script>

<svelte:head><title>Card · liquidglass</title></svelte:head>

<h1>Card</h1>
<p class="lede">GlassCard, clear over the canvas and tinted.</p>
<div class="stage">
  <Backdrop bind:ref={backdrop} />
  <div class="row">
    <GlassCard {backdrop} class="card">
      <h2>Clear card</h2>
      <p>Frosts and tints the picture behind it, so the text stays readable.</p>
    </GlassCard>
    <GlassCard material="tinted" class="card" style="background-color: rgba(20, 22, 26, 0.55); color: #fff">
      <h2>Tinted card</h2>
      <p>Glass in the card's own colour, with no picture behind it.</p>
    </GlassCard>
  </div>
</div>
