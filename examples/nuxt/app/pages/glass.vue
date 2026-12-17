<template>
  <h1>Glass</h1>
  <p class="lede">A div of glass over a painted canvas, and one tinted glass with no picture.</p>
  <div class="stage">
    <canvas :ref="scene.attach" class="backdrop" width="960" height="540" aria-hidden="true" />
    <Glass
      :backdrop="scene.canvas"
      class="on-stage"
      :style="{ left: '8%', top: '18%', width: '38%', height: '58%', borderRadius: '32px' }"
    />
    <Glass
      :backdrop="scene.canvas"
      class="on-stage"
      :style="{ left: '56%', top: '10%', width: '28%', height: '28%', borderRadius: '50%' }"
    />
    <Glass
      material="tinted"
      class="on-stage"
      :style="{
        left: '56%',
        top: '52%',
        width: '34%',
        height: '30%',
        borderRadius: '24px',
        backgroundColor: 'rgba(30, 90, 255, 0.45)',
      }"
    />
  </div>
</template>

<script setup lang="ts">
import { Glass } from '@skylence-ai/liquidglass-vue'

useHead({ title: 'Glass · liquidglass' })
const scene = useBackdrop()
</script>
