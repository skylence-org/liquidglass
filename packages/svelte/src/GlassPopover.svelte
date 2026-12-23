<script lang="ts">
  import { untrack } from 'svelte'

  import { popovers, Popup } from './popup.svelte.js'
  import type { GlassPopoverProps } from './popups.js'

  /**
   * A small surface of glass that opens against its button, after Liquid Glass UI's GlassPopover: a `popover` element in
   * the top layer, placed against the trigger and flipped when there is no room, over the live page. Open it with the
   * trigger, `bind:open` or `defaultOpen`.
   *
   *     <GlassPopover>
   *       <GlassPopoverTrigger>Remind me</GlassPopoverTrigger>
   *       <GlassPopoverContent>
   *         <GlassPopoverTitle>Remind me</GlassPopoverTitle>
   *         <GlassPopoverClose>In an hour</GlassPopoverClose>
   *       </GlassPopoverContent>
   *     </GlassPopover>
   */
  let {
    children,
    open = $bindable(),
    defaultOpen = false,
    onOpenChange,
    tempo,
  }: GlassPopoverProps = $props()

  const start = untrack(() => defaultOpen)
  const id = $props.id()
  popovers.share(
    new Popup(id, {
      open: () => open ?? start,
      ask(next, details) {
        open = next
        onOpenChange?.(next, details)
      },
      tempo: () => tempo,
    }),
  )
</script>

{@render children?.()}
