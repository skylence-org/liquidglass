<script lang="ts">
  import {
    GlassMenu,
    GlassMenuContent,
    GlassMenuItem,
    GlassMenuTrigger,
    type GlassMenuContentProps,
    type GlassMenuItemProps,
    type GlassMenuProps,
  } from '../../src/index.ts'

  let {
    open = $bindable(),
    copy = {},
    pane = {},
    triggers = ['Edit'],
    ...rest
  }: Omit<GlassMenuProps, 'children'> & {
    copy?: GlassMenuItemProps
    pane?: GlassMenuContentProps
    /** The trigger, or none of them. */
    triggers?: string[]
  } = $props()
</script>

<GlassMenu bind:open {...rest}
  >{#each triggers as word (word)}<GlassMenuTrigger tier="css">{word}</GlassMenuTrigger>{/each}<GlassMenuContent
    tier="css"
    {...pane}
    ><GlassMenuItem id="copy" value="copy" {...copy}>Copy</GlassMenuItem><GlassMenuItem id="off" disabled
      >Off</GlassMenuItem
    ><GlassMenuItem id="paste">Paste</GlassMenuItem></GlassMenuContent
  ></GlassMenu
>
