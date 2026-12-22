<script lang="ts">
  import { GlassTabPanel, GlassTabs, type GlassTabOption, type GlassTabsProps } from '../../src/index.ts'

  let {
    value = $bindable(),
    withIcon = false,
    withLabel = false,
    ...rest
  }: Omit<GlassTabsProps, 'icon' | 'label' | 'children'> & { withIcon?: boolean; withLabel?: boolean } = $props()
</script>

{#snippet svg(option: GlassTabOption)}<svg data-icon={option.value}></svg>{/snippet}
{#snippet bold(option: GlassTabOption)}<b>{option.label}</b>{/snippet}

<GlassTabs bind:value icon={withIcon ? svg : undefined} label={withLabel ? bold : undefined} {...rest}
  ><GlassTabPanel value="day" class="x">Days</GlassTabPanel><GlassTabPanel value="month" tabindex={-1}
    >Months</GlassTabPanel
  ></GlassTabs
>
