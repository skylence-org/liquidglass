<script lang="ts">
  import { GlassButton, type GlassButtonProps } from '../../src/index.ts'

  let {
    text = '',
    withIcon = false,
    ref = $bindable(null),
    ...rest
  }: Omit<GlassButtonProps, 'icon'> & { text?: string; withIcon?: boolean } = $props()
</script>

{#snippet svg()}<svg></svg>{/snippet}

<GlassButton bind:ref icon={withIcon ? svg : undefined} {...rest}>{text}</GlassButton>
