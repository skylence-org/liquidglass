<template>
  <h1>Sweep</h1>
  <p class="lede">
    The header's toggle turns the theme behind a wave (page-effects, <code>turnTheme</code>). The button here changes
    the route behind one (<code>sweepNavigate</code>): the new page is revealed as the wave crosses. Without WebGL2 a
    band plays instead; under reduced motion the page cross-fades.
  </p>
  <div class="stage">
    <canvas :ref="scene.attach" class="backdrop" width="960" height="540" aria-hidden="true" />
    <div class="row">
      <GlassButton :backdrop="scene.canvas" @click="toCard">Sweep to Card</GlassButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { GlassButton, sweepNavigate } from '@skylence-ai/liquidglass-vue'

useHead({ title: 'Sweep · liquidglass' })
const scene = useBackdrop()
const router = useRouter()
const nuxtApp = useNuxtApp()

// The wave crosses the screen while the route loads and renders, with the new page behind it. The page's
// suspense resolves (page:finish) once its code is loaded and its data is in.
function toCard(event: MouseEvent): void {
  const button = event.currentTarget
  if (!(button instanceof HTMLElement)) return
  void sweepNavigate(router, '/card', button, {
    committed: () =>
      new Promise((done) => {
        nuxtApp.hooks.hookOnce('page:finish', done)
      }),
  })
}
</script>
