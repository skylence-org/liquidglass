<script lang="ts">
  import {
    GlassButtonGroup,
    GlassButtonGroupItem,
    GlassDropdownMenu,
    GlassDropdownMenuContent,
    GlassDropdownMenuItem,
    GlassDropdownMenuSeparator,
    GlassDropdownMenuTrigger,
    type GlassDropdownMenuProps,
  } from '../../src/index.ts'

  let {
    grouped = false,
    ...rest
  }: Omit<GlassDropdownMenuProps, 'children'> & {
    /** The trigger is an item of a button group. */
    grouped?: boolean
  } = $props()
</script>

{#snippet item(props: Record<string, unknown>)}<GlassButtonGroupItem aria-label="More" {...props}
    >...</GlassButtonGroupItem
  >{/snippet}
{#snippet menu()}<GlassDropdownMenu {...rest}
    >{#if grouped}<GlassDropdownMenuTrigger child={item} />{:else}<GlassDropdownMenuTrigger tier="css"
        >Options</GlassDropdownMenuTrigger
      >{/if}<GlassDropdownMenuContent tier="css"
      ><GlassDropdownMenuItem id="rename">Rename</GlassDropdownMenuItem><GlassDropdownMenuSeparator
      /><GlassDropdownMenuItem destructive>Delete</GlassDropdownMenuItem></GlassDropdownMenuContent
    ></GlassDropdownMenu
  >{/snippet}

{#if grouped}<GlassButtonGroup tier="css">{@render menu()}</GlassButtonGroup>{:else}{@render menu()}{/if}
