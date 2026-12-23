<script lang="ts">
  import { GlassButton } from '@skylence-ai/liquidglass-svelte'
  import { gatherPage } from '@skylence-ai/liquidglass/page-effects'

  import Backdrop from '#lib/Backdrop.svelte'

  let backdrop = $state<HTMLCanvasElement | null>(null)

  // The page leans in towards the button and ripples; the button itself is left as it is.
  function lean(event: MouseEvent & { currentTarget: HTMLElement }): void {
    const button = event.currentTarget
    const box = button.getBoundingClientRect()
    gatherPage({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, { keep: button })
  }
</script>

<svelte:head><title>Lean · liquidglass</title></svelte:head>

<h1>Lean</h1>
<p class="lede">The page leans in towards the button and ripples (page-effects), drawn by the glass's renderer.</p>
<div class="stage">
  <Backdrop bind:ref={backdrop} />
  <div class="row">
    <GlassButton {backdrop} onclick={lean}>Lean the page</GlassButton>
  </div>
</div>
