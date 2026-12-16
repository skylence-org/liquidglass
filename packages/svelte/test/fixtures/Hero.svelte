<script lang="ts">
  import { Glass } from '../../src/index.ts'

  let scene = $state<HTMLCanvasElement | null>(null)
</script>

<canvas bind:this={scene} width="200" height="100"></canvas>
<Glass id="r" backdrop={scene} style="width: 120px; height: 40px" />
