<script lang="ts">
  import { GlassTabBar, GlassTabBarPanel, type GlassTabBarItem, type GlassTabBarProps } from '../../src/index.ts'

  let {
    value = $bindable(),
    withPanels = false,
    ...rest
  }: Omit<GlassTabBarProps, 'icon' | 'label' | 'children'> & { withPanels?: boolean } = $props()
</script>

{#snippet svg(item: GlassTabBarItem)}<svg data-icon={item.value}></svg>{/snippet}
{#snippet panels()}<GlassTabBarPanel value="home" class="x">Homes</GlassTabBarPanel><GlassTabBarPanel
    value="me"
    tabindex={-1}>Mine</GlassTabBarPanel
  >{/snippet}

<GlassTabBar bind:value icon={svg} children={withPanels ? panels : undefined} {...rest} />
