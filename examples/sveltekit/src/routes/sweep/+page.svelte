<script lang="ts">
  import { GlassButton } from '@skylence-ai/liquidglass-svelte'
  import { sweepFrom, sweepPage } from '@skylence-ai/liquidglass/page-effects'

  import { goto } from '$app/navigation'
  import Backdrop from '#lib/Backdrop.svelte'

  let backdrop = $state<HTMLCanvasElement | null>(null)

  // The wave crosses the screen while the route changes, with the new page behind it: `goto` settles once the page
  // has been updated.
  function toCard(event: MouseEvent & { currentTarget: HTMLElement }): void {
    const change = (): Promise<void> => goto('/card')
    if (!sweepPage({ ...sweepFrom(event.currentTarget), work: Promise.resolve(), change })) void change()
  }
</script>

<svelte:head><title>Sweep · liquidglass</title></svelte:head>

<h1>Sweep</h1>
<p class="lede">
  The header's toggle turns the theme behind a wave (page-effects, <code>turnTheme</code>). The button here changes the
  route behind one (<code>sweepPage</code>): the new page is revealed as the wave crosses. Without WebGL2 a band plays
  instead; under reduced motion the page cross-fades.
</p>
<div class="stage">
  <Backdrop bind:ref={backdrop} />
  <div class="row">
    <GlassButton {backdrop} onclick={toCard}>Sweep to Card</GlassButton>
  </div>
</div>
