<script lang="ts">
  import '@skylence-ai/liquidglass-svelte/glass.css'
  import '../app.css'

  import { turnTheme } from '@skylence-ai/liquidglass/page-effects'

  let { children } = $props()

  const pages = [
    { href: '/glass', label: 'Glass' },
    { href: '/button', label: 'Button' },
    { href: '/card', label: 'Card' },
    { href: '/switch', label: 'Switch' },
    { href: '/components', label: 'Components' },
    { href: '/lean', label: 'Lean' },
    { href: '/sweep', label: 'Sweep' },
  ]

  // Turns the page into the other theme behind a wave (page-effects, turnTheme): the theme is on <html data-theme>.
  function toggle(event: MouseEvent & { currentTarget: HTMLElement }): void {
    const to = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    turnTheme(to, event.currentTarget, (theme) => {
      document.documentElement.dataset.theme = theme
      try {
        localStorage.setItem('liquidglass-theme', theme)
      } catch {
        // Private mode or blocked storage: the theme still turns, it just is not kept.
      }
    })
  }
</script>

<header class="bar">
  <a href="/" class="brand">liquidglass</a>
  <nav aria-label="Demos">
    {#each pages as page (page.href)}
      <a href={page.href}>{page.label}</a>
    {/each}
  </nav>
  <button type="button" class="theme-toggle" onclick={toggle}>Toggle theme</button>
</header>
<main>{@render children()}</main>
