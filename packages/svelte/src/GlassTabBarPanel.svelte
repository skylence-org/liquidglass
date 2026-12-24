<script lang="ts">
  import { barAround, panelId, tabId } from './tabs.js'
  import type { GlassTabBarPanelProps } from './types.js'

  /** The panel of the tab of this `value`: shown while that tab is selected, and kept, with its state, while another is. Put it inside GlassTabBar. */
  let { value, children, ...rest }: GlassTabBarPanelProps = $props()

  const bar = barAround()
</script>

<div
  tabindex={0}
  {...rest}
  role="tabpanel"
  id={panelId(bar.id, value)}
  aria-labelledby={tabId(bar.id, value)}
  hidden={bar.value !== value}
>
  {@render children?.()}
</div>
