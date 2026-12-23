<script lang="ts">
  import {
    GlassButtonGroup,
    GlassButtonGroupItem,
    GlassButtonGroupSeparator,
    GlassButtonGroupText,
    type GlassButtonGroupItemProps,
    type GlassButtonGroupProps,
  } from '../../src/index.ts'

  let {
    value = $bindable(),
    item = {},
    ...rest
  }: Omit<GlassButtonGroupProps, 'children'> & { item?: GlassButtonGroupItemProps } = $props()
</script>

<GlassButtonGroup bind:value {...rest}
  ><GlassButtonGroupItem value="a" {...item}>A</GlassButtonGroupItem><GlassButtonGroupItem value="b" {...item}
    >B</GlassButtonGroupItem
  ><GlassButtonGroupSeparator /><GlassButtonGroupText>3</GlassButtonGroupText><GlassButtonGroupItem value="c" {...item}
    >C</GlassButtonGroupItem
  ></GlassButtonGroup
>
