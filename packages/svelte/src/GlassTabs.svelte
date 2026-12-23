<script lang="ts">
  import { createTabs, type GlassTabs } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import { made, stable } from './made.svelte.js'
  import { firstOf, panelId, shareTabs, tabId } from './tabs.js'
  import type { GlassTabsProps } from './types.js'

  /**
   * Tabs made of glass, after Liquid Glass UI's GlassTabs: a tab list (the WAI-ARIA tabs pattern: one
   * tab stop, arrows, Home and End, panels the tabs control) whose selection is a pill the glass
   * slides to the chosen tab as a lens, once it can (WebGL2); before that, and where it cannot,
   * `glass.css` draws the track and the pill (`data-glass-tabs`). Use it bound (`bind:value`) or on its
   * own (`defaultValue`), with `onValueChange` to hear of a choice. The `icon` and `label` snippets,
   * given the option, are a tab's icon and its label. Everything else goes to the tab list. Put the
   * panels, GlassTabPanel, inside it.
   */
  let {
    options,
    value = $bindable(),
    defaultValue,
    onValueChange,
    orientation = 'horizontal',
    activation,
    name,
    size = 'md',
    tier,
    icon,
    label,
    children,
    id,
    ref = $bindable(null),
    ...rest
  }: GlassTabsProps = $props()

  const own = $props.id()
  const base = $derived(id ?? own)
  const first = $derived(firstOf(options))
  const start = untrack(() => (defaultValue === undefined ? first : defaultValue))
  const selected = $derived(value === undefined ? start : value)
  // The one tab stop: the selected tab, else (none is) the first that can be reached.
  const stop = $derived(options.some((option) => option.value === selected) ? selected : first)
  shareTabs({
    get id() {
      return base
    },
    get value() {
      return selected
    },
  })

  const given = stable(() => ({ orientation, activation, name, size, tier }))
  let tabs: GlassTabs | null = null
  // Svelte renders the marks too, so the tabs report a choice and the new value comes back as `selected`.
  $effect(() => {
    const now = selected
    tabs?.select(now)
  })
</script>

<div
  {...rest}
  {id}
  role="tablist"
  aria-orientation={orientation}
  data-glass-tabs=""
  data-glass-size={size}
  data-orientation={orientation}
  bind:this={ref}
  {@attach made(
    given(),
    (node, now) =>
      createTabs(node, {
        ...now,
        value: selected,
        controlled: true,
        onValueChange: (next) => {
          value = next
          onValueChange?.(next)
        },
      }),
    (made) => {
      tabs = made
    },
  )}
>
  <!-- In a block of its own: an `each` alone in its element empties it when its last item goes, and what the glass put there with it. -->
  {#if options.length > 0}{#each options as option (option.value)}<button
        type="button"
        role="tab"
        id={tabId(base, option.value)}
        data-value={option.value}
        aria-selected={option.value === selected}
        aria-controls={children === undefined ? undefined : panelId(base, option.value)}
        aria-label={option['aria-label']}
        tabindex={option.value === stop ? 0 : -1}
        disabled={option.disabled}
        >{@render icon?.(option)}{#if label}{@render label(option)}{:else}{option.label}{/if}</button
      >{/each}{/if}
</div>{@render children?.()}
