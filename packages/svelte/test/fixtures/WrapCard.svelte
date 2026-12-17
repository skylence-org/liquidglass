<script lang="ts">
  import { GlassCard, type GlassCardProps } from '../../src/index.ts'

  let { text = '', ref = $bindable(null), ...rest }: GlassCardProps & { text?: string } = $props()
</script>

<GlassCard bind:ref {...rest}>{text}</GlassCard>
