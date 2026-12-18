<template>
  <header class="bar">
    <NuxtLink to="/" class="brand">liquidglass</NuxtLink>
    <nav aria-label="Demos">
      <NuxtLink v-for="page in pages" :key="page.to" :to="page.to">{{ page.label }}</NuxtLink>
    </nav>
  </header>
  <main>
    <slot />
  </main>
</template>

<script setup lang="ts">
const pages = [
  { to: '/glass', label: 'Glass' },
  { to: '/button', label: 'Button' },
  { to: '/card', label: 'Card' },
  { to: '/lean', label: 'Lean' },
  { to: '/sweep', label: 'Sweep' },
]
</script>
