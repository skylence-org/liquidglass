<template>
  <h1>Button</h1>
  <p class="lede">GlassButton in its four sizes over the canvas, and a tinted one.</p>
  <div class="stage">
    <canvas :ref="scene.attach" class="backdrop" width="960" height="540" aria-hidden="true" />
    <div class="row">
      <GlassButton v-for="size in sizes" :key="size" :size="size" :backdrop="scene.canvas">{{ size }}</GlassButton>
      <GlassButton material="tinted" :style="{ backgroundColor: '#3b82f6', color: '#fff' }">tinted</GlassButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { GlassButton } from '@skylence-ai/liquidglass-vue'

useHead({ title: 'Button · liquidglass' })
const sizes = ['sm', 'md', 'lg', 'xl'] as const
const scene = useBackdrop()
</script>
