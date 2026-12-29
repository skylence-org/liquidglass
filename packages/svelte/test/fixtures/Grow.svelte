<script lang="ts">
  import {
    GlassButtonGroup,
    GlassButtonGroupItem,
    GlassMenu,
    GlassMenuContent,
    GlassMenuItem,
    GlassMenuTrigger,
  } from '../../src/index.ts'

  /** A menu out of a button over `backdrop` (made anew for each `id`), or out of an item of a group that is. */
  let {
    backdrop,
    id = 'b',
    grouped = false,
    open,
  }: { backdrop: HTMLCanvasElement; id?: string; grouped?: boolean; open?: boolean } = $props()
</script>

{#snippet item(props: Record<string, unknown>)}<GlassButtonGroupItem {...props}>More</GlassButtonGroupItem>{/snippet}
{#snippet rows()}<GlassMenuContent
    ><GlassMenuItem>Copy</GlassMenuItem><GlassMenuItem>Paste</GlassMenuItem></GlassMenuContent
  >{/snippet}

{#if grouped}<GlassButtonGroup id="g" {backdrop} style="position:absolute;left:20px;top:20px"
    ><GlassButtonGroupItem>Cut</GlassButtonGroupItem><GlassMenu {open}
      ><GlassMenuTrigger child={item} />{@render rows()}</GlassMenu
    ></GlassButtonGroup
  >{:else}<GlassMenu
    >{#key id}<GlassMenuTrigger {id} {backdrop} style="position:absolute;left:20px;top:20px;width:120px;height:40px">Edit</GlassMenuTrigger
      >{/key}{@render rows()}</GlassMenu
  >{/if}
