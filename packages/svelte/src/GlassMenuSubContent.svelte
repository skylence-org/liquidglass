<script lang="ts">
  import { untrack } from 'svelte'

  import { inlineStyle } from './glass.js'
  import { menus } from './popup.svelte.js'
  import type { GlassMenuPartProps } from './popups.js'

  /** The submenu: a card of the same glass beside its row. The core makes it a popup when its row opens it. */
  let { style, children, ...rest }: GlassMenuPartProps = $props()

  const menu = menus.around()
  const firstStyle = untrack(() => style)
</script>

<!-- (The core gives it the role menu.) -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  data-glass-menu-sub-content=""
  data-glass-menu=""
  data-glass-tempo={menu.tempo}
  tabindex={-1}
  style={firstStyle}
  {...rest}
  {@attach inlineStyle(style)}>{@render children?.()}</div
>
