<script lang="ts">
  import { createDropdownMenu, createMenu } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import { inlineStyle } from './glass.js'
  import { menus, paneOf } from './popup.svelte.js'
  import type { GlassMenuContentProps } from './popups.js'

  /** The surface both menus share; the dropdown menu is the same one under another kind, centred on its button and 12 px clear of it. */
  let {
    dropdown = false,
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
    loop,
    closeOnEscape,
    closeOnOutsidePress,
    style,
    ref = $bindable(null),
    ...rest
  }: GlassMenuContentProps & { dropdown?: boolean } = $props()

  const menu = menus.around()
  const place = $derived(
    dropdown ? ({ align: 'center', sideOffset: menu.over === undefined ? 12 : 0 } as const) : undefined,
  )
  const pane = paneOf(
    menu,
    () => ({
      tint,
      blur,
      optics,
      backdrop: backdrop ?? undefined,
      live,
      tier,
      side,
      align: align ?? place?.align,
      sideOffset: sideOffset ?? place?.sideOffset,
      alignOffset,
      over: menu.over,
      from: menu.from,
      loop,
      closeOnEscape,
      closeOnOutsidePress,
    }),
    (node, options) =>
      (dropdown ? createDropdownMenu : createMenu)(node, {
        ...options,
        onToggle: (next, focus) => menu.toggle(next, focus),
        onDismiss: (dismissal) => menu.dismiss(dismissal),
      }),
  )
  // The menu writes where it lies on the element: a later style of yours leaves it (`inlineStyle`).
  const firstStyle = untrack(() => style)
</script>

<!-- (The core gives it the role menu.) -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  id={menu.id}
  popover="manual"
  data-glass-popup={dropdown ? 'dropdown-menu' : 'menu'}
  data-glass-menu=""
  data-glass-card=""
  data-glass-tempo={menu.tempo}
  tabindex={-1}
  style={firstStyle}
  {...rest}
  bind:this={ref}
  {@attach pane()}
  {@attach inlineStyle(style)}>{@render children?.()}</div
>
