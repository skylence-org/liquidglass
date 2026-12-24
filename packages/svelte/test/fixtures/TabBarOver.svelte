<script lang="ts">
  import { GlassTabBar, type GlassTabBarProps } from '../../src/index.ts'

  let { ...rest }: Omit<GlassTabBarProps, 'backdrop'> = $props()
  let canvas = $state<HTMLCanvasElement | null>(null)
</script>

<canvas bind:this={canvas} width="400" height="200" style="position:absolute;left:0;top:0"></canvas>
<GlassTabBar {...rest} backdrop={canvas} />
