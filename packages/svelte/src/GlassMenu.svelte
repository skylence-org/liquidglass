<script lang="ts">
  import { untrack } from 'svelte'

  import { menus, Popup } from './popup.svelte.js'
  import type { GlassMenuProps } from './popups.js'

  /**
   * A menu of glass that opens against its button, after Liquid Glass UI's GlassMenu: a `popover` element in the top
   * layer, its items taking focus one at a time (the arrows, Home, End, typing a word). Open it with the trigger,
   * `bind:open` or `defaultOpen`.
   *
   *     <GlassMenu>
   *       <GlassMenuTrigger>Edit</GlassMenuTrigger>
   *       <GlassMenuContent>
   *         <GlassMenuItem onSelect={copy}>Copy</GlassMenuItem>
   *         <GlassMenuSeparator />
   *         <GlassMenuItem destructive>Delete</GlassMenuItem>
   *       </GlassMenuContent>
   *     </GlassMenu>
   */
  let {
    children,
    open = $bindable(),
    defaultOpen = false,
    onOpenChange,
    tempo,
    over,
    from,
  }: GlassMenuProps = $props()

  const start = untrack(() => defaultOpen)
  const id = $props.id()
  menus.share(
    new Popup(id, {
      open: () => open ?? start,
      ask(next, details) {
        open = next
        onOpenChange?.(next, details)
      },
      tempo: () => tempo,
      over: () => over,
      from: () => from,
    }),
  )
</script>

{@render children?.()}
