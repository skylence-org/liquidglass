<script lang="ts">
  import { createPopover } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import { inlineStyle } from './glass.js'
  import { paneOf, popovers } from './popup.svelte.js'
  import type { GlassPopoverContentProps } from './popups.js'

  /**
   * The popover itself: placed against its trigger, 18rem wide (a class or a style for another), never a scroll box
   * itself (the glass is drawn a little past its edge): long content scrolls in an element of its own inside. It is
   * rendered shut and shown by the browser (the top layer) when the popover opens.
   */
  let {
    children,
    tint,
    blur,
    optics,
    backdrop,
    live,
    tier,
    side,
    align,
    sideOffset,
    alignOffset,
    over,
    from,
    closeOnEscape,
    closeOnOutsidePress,
    style,
    ref = $bindable(null),
    ...rest
  }: GlassPopoverContentProps = $props()

  const popover = popovers.around()
  const pane = paneOf(
    popover,
    () => ({
      tint,
      blur,
      optics,
      backdrop: backdrop ?? undefined,
      live,
      tier,
      side,
      align,
      sideOffset,
      alignOffset,
      over,
      from,
      closeOnEscape,
      closeOnOutsidePress,
    }),
    (node, options) =>
      createPopover(node, {
        ...options,
        onToggle: (next) => popover.toggle(next),
        onDismiss: (dismissal) => popover.dismiss(dismissal),
      }),
  )
  // The popover writes where it lies on the element: a later style of yours leaves it (`inlineStyle`).
  const firstStyle = untrack(() => style)
</script>

<div
  id={popover.id}
  popover="manual"
  data-glass-popup="popover"
  data-glass-card=""
  data-glass-tempo={popover.tempo}
  role="dialog"
  tabindex={-1}
  style={firstStyle}
  {...rest}
  bind:this={ref}
  {@attach pane()}
  {@attach inlineStyle(style)}>{@render children?.()}</div
>
