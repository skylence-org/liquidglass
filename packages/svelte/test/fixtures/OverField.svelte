<script lang="ts">
  import { GlassInput } from '../../src/index.ts'

  let scene = $state<HTMLCanvasElement | null>(null)
</script>

<canvas bind:this={scene} width="300" height="200"></canvas>
<GlassInput backdrop={scene} aria-label="Name" />
