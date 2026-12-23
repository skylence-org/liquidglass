<script lang="ts">
  import {
    GlassDialog,
    GlassDialogClose,
    GlassDialogContent,
    GlassDialogDescription,
    GlassDialogFooter,
    GlassDialogIcon,
    GlassDialogTitle,
    GlassDialogTrigger,
    type GlassDialogCloseProps,
    type GlassDialogContentProps,
    type GlassDialogProps,
  } from '../../src/index.ts'

  let {
    open = $bindable(),
    content = {},
    save = {},
    stack,
    own = false,
    field = false,
    ...rest
  }: Omit<GlassDialogProps, 'children'> & {
    content?: GlassDialogContentProps
    save?: GlassDialogCloseProps
    stack?: boolean | undefined
    /** The trigger is a button of the page's own. */
    own?: boolean
    /** A text field before the answers. */
    field?: boolean
  } = $props()
</script>

{#snippet button(props: Record<string, unknown>)}<button id="t" type="button" {...props}>Rename</button>{/snippet}

<GlassDialog bind:open {...rest}
  >{#if own}<GlassDialogTrigger child={button} />{:else}<GlassDialogTrigger id="t">Rename</GlassDialogTrigger
    >{/if}<GlassDialogContent {...content}
    ><GlassDialogIcon>!</GlassDialogIcon><GlassDialogTitle>Rename Board</GlassDialogTitle><GlassDialogDescription
      >Everyone on the team will see the new name.</GlassDialogDescription
    >{#if field}<input id="field" value="Roadmap" />{/if}<GlassDialogFooter {stack}
      ><GlassDialogClose value="cancel">Cancel</GlassDialogClose><GlassDialogClose
        variant="solid"
        value="save"
        {...save}>Save</GlassDialogClose
      ></GlassDialogFooter
    ></GlassDialogContent
  ></GlassDialog
>
