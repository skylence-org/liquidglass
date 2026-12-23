<script lang="ts">
  import { panelId, tabId, tabsAround } from './tabs.js'
  import type { GlassTabPanelProps } from './types.js'

  /** The panel of the tab of this `value`: shown while that tab is selected. Put it inside GlassTabs. */
  let { value, children, ...rest }: GlassTabPanelProps = $props()

  const tabs = tabsAround()
</script>

<div
  tabindex={0}
  {...rest}
  role="tabpanel"
  id={panelId(tabs.id, value)}
  aria-labelledby={tabId(tabs.id, value)}
  hidden={tabs.value !== value}
>
  {@render children?.()}
</div>
