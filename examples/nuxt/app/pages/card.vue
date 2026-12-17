<template>
  <h1>Card</h1>
  <p class="lede">GlassCard, clear over the canvas and tinted.</p>
  <div class="stage">
    <canvas :ref="scene.attach" class="backdrop" width="960" height="540" aria-hidden="true" />
    <div class="row">
      <GlassCard :backdrop="scene.canvas" class="card">
        <h2>Clear card</h2>
        <p>Frosts and tints the picture behind it, so the text stays readable.</p>
      </GlassCard>
      <GlassCard material="tinted" class="card" :style="{ backgroundColor: 'rgba(20, 22, 26, 0.55)', color: '#fff' }">
        <h2>Tinted card</h2>
        <p>Glass in the card's own colour, with no picture behind it.</p>
      </GlassCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { GlassCard } from '@skylence-ai/liquidglass-vue'

useHead({ title: 'Card · liquidglass' })
const scene = useBackdrop()
</script>
