<script lang="ts">
  import {
    GlassMenu,
    GlassMenuCheckboxItem,
    GlassMenuContent,
    GlassMenuGroup,
    GlassMenuItem,
    GlassMenuLabel,
    GlassMenuRadioGroup,
    GlassMenuRadioItem,
    GlassMenuSeparator,
    GlassMenuShortcut,
    GlassMenuSub,
    GlassMenuSubContent,
    GlassMenuSubTrigger,
    GlassMenuTrigger,
    type GlassMenuCheckboxItemProps,
    type GlassMenuContentProps,
    type GlassMenuProps,
    type GlassMenuRadioGroupProps,
  } from '../../src/index.ts'

  /** Every part of a menu. */
  let {
    pane = {},
    checked = $bindable(),
    bold = {},
    align = $bindable(),
    radios = {},
    share = false,
    ...rest
  }: Omit<GlassMenuProps, 'children'> & {
    pane?: GlassMenuContentProps
    checked?: boolean | undefined
    bold?: Omit<GlassMenuCheckboxItemProps, 'checked'>
    align?: string | undefined
    radios?: Omit<GlassMenuRadioGroupProps, 'value'>
    /** The submenu can be opened. */
    share?: boolean
  } = $props()
</script>

<GlassMenu {...rest}
  ><GlassMenuTrigger tier="css">Edit</GlassMenuTrigger><GlassMenuContent tier="css" class="x" {...pane}
    ><GlassMenuItem id="copy" value="copy">Copy<GlassMenuShortcut class="keys">⌘C</GlassMenuShortcut></GlassMenuItem
    ><GlassMenuItem disabled destructive>Delete</GlassMenuItem><GlassMenuSeparator /><GlassMenuGroup
      ><GlassMenuLabel>Style</GlassMenuLabel><GlassMenuCheckboxItem id="bold" value="bold" bind:checked {...bold}
        >Bold</GlassMenuCheckboxItem
      ><GlassMenuCheckboxItem id="italic" checked={false} disabled>Italic</GlassMenuCheckboxItem></GlassMenuGroup
    ><GlassMenuRadioGroup bind:value={align} {...radios}
      ><GlassMenuRadioItem id="left" value="left">Left</GlassMenuRadioItem><GlassMenuRadioItem id="right" value="right"
        >Right</GlassMenuRadioItem
      ></GlassMenuRadioGroup
    ><GlassMenuSub
      ><GlassMenuSubTrigger id="row" disabled={!share}>Share</GlassMenuSubTrigger><GlassMenuSubContent id="sub" class="sub"
        ><GlassMenuItem id="mail">Mail</GlassMenuItem></GlassMenuSubContent
      ></GlassMenuSub
    ></GlassMenuContent
  ></GlassMenu
>
