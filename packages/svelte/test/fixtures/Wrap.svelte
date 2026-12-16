<script lang="ts">
  import { Glass, type GlassProps } from '../../src/index.ts'

  let { text = '', ref = $bindable(null), ...rest }: GlassProps & { text?: string } = $props()
</script>

<Glass bind:ref {...rest}>{text}</Glass>
