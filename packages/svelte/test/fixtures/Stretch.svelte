<script lang="ts">
  import {
    GlassButtonGroup,
    GlassButtonGroupItem,
    GlassDropdownMenu,
    GlassDropdownMenuContent,
    GlassDropdownMenuItem,
    GlassDropdownMenuTrigger,
  } from '../../src/index.ts'

  /** A dropdown menu out of a button over `backdrop` (made anew for each `id`), or out of an item of a group that is. */
  let {
    backdrop,
    id = 'b',
    grouped = false,
    open,
  }: { backdrop: HTMLCanvasElement; id?: string; grouped?: boolean; open?: boolean } = $props()
</script>

{#snippet item(props: Record<string, unknown>)}<GlassButtonGroupItem {...props}>More</GlassButtonGroupItem>{/snippet}
{#snippet rows()}<GlassDropdownMenuContent
    ><GlassDropdownMenuItem>Copy</GlassDropdownMenuItem><GlassDropdownMenuItem>Paste</GlassDropdownMenuItem></GlassDropdownMenuContent
  >{/snippet}

{#if grouped}<GlassButtonGroup id="g" {backdrop} style="position:absolute;left:20px;top:20px"
    ><GlassButtonGroupItem>Cut</GlassButtonGroupItem><GlassDropdownMenu {open}
      ><GlassDropdownMenuTrigger child={item} />{@render rows()}</GlassDropdownMenu
    ></GlassButtonGroup
  >{:else}<GlassDropdownMenu
    >{#key id}<GlassDropdownMenuTrigger {id} {backdrop} style="position:absolute;left:20px;top:20px;width:120px;height:40px">Edit</GlassDropdownMenuTrigger
      >{/key}{@render rows()}</GlassDropdownMenu
  >{/if}
