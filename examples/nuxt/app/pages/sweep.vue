<template>
  <h1>Sweep</h1>
  <p class="lede">
    A wave crosses the page as the route changes, or as the theme turns (page-effects, <code>sweepPage</code>). Without
    WebGL2 a band plays instead; under reduced motion the page cross-fades.
  </p>
  <div class="stage">
    <canvas :ref="scene.attach" class="backdrop" width="960" height="540" aria-hidden="true" />
    <div class="row">
      <GlassButton :backdrop="scene.canvas" @click="toCard">Sweep to Card</GlassButton>
      <GlassButton :backdrop="scene.canvas" @click="turn">Turn the theme</GlassButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { GlassButton, sweepNavigate } from '@skylence-ai/liquidglass-vue'
import { turnTheme } from '@skylence-ai/liquidglass/page-effects'

useHead({ title: 'Sweep · liquidglass' })
const scene = useBackdrop()
const router = useRouter()
const nuxtApp = useNuxtApp()

// The wave crosses the screen while the route loads and renders, with the new page behind it. The page's
// suspense resolves (page:finish) once its code is loaded and its data is in.
function toCard(event: MouseEvent): void {
  const button = event.currentTarget
  if (!(button instanceof HTMLElement)) return
  sweepNavigate(router, '/card', button, {
    committed: () =>
      new Promise((done) => {
        nuxtApp.hooks.hookOnce('page:finish', done)
      }),
  })
}

function turn(event: MouseEvent): void {
  const button = event.currentTarget
  if (!(button instanceof HTMLElement)) return
  const to = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  turnTheme(to, button, (theme) => {
    document.documentElement.dataset.theme = theme
  })
}
</script>
