<template>
  <header class="bar">
    <NuxtLink to="/" class="brand">liquidglass</NuxtLink>
    <nav aria-label="Demos">
      <NuxtLink v-for="page in pages" :key="page.to" :to="page.to">{{ page.label }}</NuxtLink>
    </nav>
    <button type="button" class="theme-toggle" @click="toggle">Toggle theme</button>
  </header>
  <main>
    <slot />
  </main>
</template>

<script setup lang="ts">
import { turnTheme } from '@skylence-ai/liquidglass/page-effects'

const pages = [
  { to: '/glass', label: 'Glass' },
  { to: '/button', label: 'Button' },
  { to: '/card', label: 'Card' },
  { to: '/switch', label: 'Switch' },
  { to: '/components', label: 'Components' },
  { to: '/lean', label: 'Lean' },
  { to: '/sweep', label: 'Sweep' },
]

// Turns the page into the other theme behind a wave (page-effects, turnTheme): the theme is on <html data-theme>.
function toggle(event: MouseEvent): void {
  const button = event.currentTarget
  if (!(button instanceof HTMLElement)) return
  const to = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  turnTheme(to, button, (theme) => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('liquidglass-theme', theme)
    } catch {
      // Private mode or blocked storage: the theme still turns, it just is not kept.
    }
  })
}
</script>
