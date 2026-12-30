<script lang="ts">
  import {
    GlassButtonGroup,
    GlassButtonGroupItem,
    GlassPopover,
    GlassPopoverClose,
    GlassPopoverContent,
    GlassPopoverTitle,
    GlassPopoverTrigger,
  } from '../../src/index.ts'

  /** A popover out of a button over `backdrop` (made anew for each `id`), or out of an item of a group that is. */
  let {
    backdrop,
    id = 'b',
    grouped = false,
    open,
  }: { backdrop: HTMLCanvasElement; id?: string; grouped?: boolean; open?: boolean } = $props()
</script>

{#snippet item(props: Record<string, unknown>)}<GlassButtonGroupItem {...props}>More</GlassButtonGroupItem>{/snippet}
{#snippet rows()}<GlassPopoverContent over="center"
    ><GlassPopoverTitle>Edit</GlassPopoverTitle><GlassPopoverClose>Close</GlassPopoverClose></GlassPopoverContent
  >{/snippet}

{#if grouped}<GlassButtonGroup id="g" {backdrop} style="position:absolute;left:20px;top:20px"
    ><GlassButtonGroupItem>Cut</GlassButtonGroupItem><GlassPopover {open}
      ><GlassPopoverTrigger child={item} />{@render rows()}</GlassPopover
    ></GlassButtonGroup
  >{:else}<GlassPopover
    >{#key id}<GlassPopoverTrigger {id} {backdrop} style="position:absolute;left:20px;top:20px;width:120px;height:40px">Edit</GlassPopoverTrigger
      >{/key}{@render rows()}</GlassPopover
  >{/if}
