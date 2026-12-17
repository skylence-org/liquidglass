<template>
  <h1>Lean</h1>
  <p class="lede">The page leans in towards the button and ripples (page-effects), drawn by the glass's renderer.</p>
  <div class="stage">
    <canvas :ref="scene.attach" class="backdrop" width="960" height="540" aria-hidden="true" />
    <div class="row">
      <GlassButton :backdrop="scene.canvas" @click="lean">Lean the page</GlassButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { GlassButton } from '@skylence-ai/liquidglass-vue'
import { gatherPage } from '@skylence-ai/liquidglass/page-effects'

useHead({ title: 'Lean · liquidglass' })
const scene = useBackdrop()

// The page leans in towards the button and ripples; the button itself is left as it is.
function lean(event: MouseEvent): void {
  const button = event.currentTarget
  if (!(button instanceof HTMLElement)) return
  const box = button.getBoundingClientRect()
  gatherPage({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, { keep: button })
}
</script>
