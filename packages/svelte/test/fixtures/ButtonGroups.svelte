<script lang="ts">
  import { GlassButtonGroup, GlassButtonGroupItem, type GlassButtonGroupProps } from '../../src/index.ts'

  /** A group of groups. */
  let props: Omit<GlassButtonGroupProps, 'children'> = $props()
</script>

<GlassButtonGroup {...props}
  ><GlassButtonGroup tier="css"><GlassButtonGroupItem value="a">A</GlassButtonGroupItem></GlassButtonGroup
  ><GlassButtonGroup tier="css" orientation="vertical"
    ><GlassButtonGroupItem value="b">B</GlassButtonGroupItem></GlassButtonGroup
  ></GlassButtonGroup
>
