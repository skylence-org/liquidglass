<script lang="ts">
  import {
    GlassPopover,
    GlassPopoverClose,
    GlassPopoverContent,
    GlassPopoverDescription,
    GlassPopoverTitle,
    GlassPopoverTrigger,
    type GlassPopoverCloseProps,
    type GlassPopoverContentProps,
    type GlassPopoverProps,
  } from '../../src/index.ts'

  let {
    open = $bindable(),
    pane = {},
    hour = {},
    own = false,
    ...rest
  }: Omit<GlassPopoverProps, 'children'> & {
    pane?: GlassPopoverContentProps
    hour?: GlassPopoverCloseProps
    /** The trigger is a button of the page's own. */
    own?: boolean
  } = $props()
</script>

{#snippet button(props: Record<string, unknown>)}<button id="own" type="button" {...props}>Open</button>{/snippet}

<GlassPopover bind:open {...rest}
  >{#if own}<GlassPopoverTrigger child={button} />{:else}<GlassPopoverTrigger id="t" size="sm" tier="css"
      >Remind me</GlassPopoverTrigger
    >{/if}<GlassPopoverContent tier="css" class="x" {...pane}
    ><GlassPopoverTitle class="title">Remind me</GlassPopoverTitle><GlassPopoverDescription
      >About this message.</GlassPopoverDescription
    ><GlassPopoverClose id="hour" {...hour}>In an hour</GlassPopoverClose><GlassPopoverClose id="last" variant="solid"
      >Tomorrow</GlassPopoverClose
    ></GlassPopoverContent
  ></GlassPopover
>
