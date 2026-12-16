<script lang="ts">
  import { GlassButton } from '../../src/index.ts'

  let canvas = $state<HTMLCanvasElement | null>(null)
</script>

<canvas
  bind:this={canvas}
  width="300"
  height="200"
  style="position: absolute; left: 0; top: 0; width: 300px; height: 200px; background: #fff"
></canvas>
<GlassButton id="b" backdrop={canvas} style="position: absolute; left: 20px; top: 40px">Play</GlassButton>
