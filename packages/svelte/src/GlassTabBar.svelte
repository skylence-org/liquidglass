<script lang="ts">
  import { createTabBar, type GlassTabBar as Bar } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import { made, stable } from './made.svelte.js'
  import { firstOf, panelId, shareBar, tabId } from './tabs.js'
  import type { GlassTabBarProps } from './types.js'

  /**
   * A tab bar of glass, after Liquid Glass UI's GlassTabBar: icons over labels in one bar. A press lifts the chosen
   * tab's pill into a lens that follows the pointer along the bar and settles on the tab it is let go over, while the
   * bar swells and stretches after a pointer that leaves it. It is a tab list (the WAI-ARIA tabs pattern: one tab
   * stop, arrows, Home and End, panels the tabs control). Use it bound (`bind:value`) or on its own (`defaultValue`),
   * with `onValueChange` to hear of a choice. The `icon` snippet, given the item, is a tab's icon, shown at 28 px.
   * Before the glass draws, and where it cannot, `glass.css` draws the bar (`data-glass-tab-bar`) and the pill moves
   * to the chosen tab. Everything else goes to the bar; `--glass-tab-bar-accent` is the chosen tab's colour. Put the
   * panels, GlassTabBarPanel, inside it: they come before the bar in the page.
   */
  let {
    items,
    value = $bindable(),
    defaultValue,
    onValueChange,
    activation,
    name,
    backdrop,
    tint,
    live,
    tier,
    icon,
    label,
    children,
    id,
    ref = $bindable(null),
    ...rest
  }: GlassTabBarProps = $props()

  const own = $props.id()
  const base = $derived(id ?? own)
  const first = $derived(firstOf(items))
  const start = untrack(() => (defaultValue === undefined ? first : defaultValue))
  const selected = $derived(value === undefined ? start : value)
  // The one tab stop: the selected tab, else (none is) the first that can be reached.
  const stop = $derived(items.some((item) => item.value === selected) ? selected : first)
  shareBar({
    get id() {
      return base
    },
    get value() {
      return selected
    },
  })

  const given = stable(() => ({ activation, name, backdrop: backdrop ?? undefined, tint, live, tier }))
  let bar: Bar | null = null
  // Svelte renders the marks too, so the bar reports a choice and the new value comes back as `selected`.
  $effect(() => {
    const now = selected
    bar?.select(now)
  })
</script>

{@render children?.()}<div
  {...rest}
  {id}
  role="tablist"
  aria-orientation="horizontal"
  data-glass=""
  data-glass-tab-bar=""
  bind:this={ref}
  {@attach made(
    given(),
    (node, now) =>
      createTabBar(node, {
        ...now,
        value: selected,
        controlled: true,
        onValueChange: (next) => {
          value = next
          onValueChange?.(next)
        },
      }),
    (made) => {
      bar = made
    },
  )}
>
  <!-- In a block of its own: an `each` alone in its element empties it when its last item goes, and what the glass put there with it. -->
  {#if items.length > 0}{#each items as item (item.value)}<button
        type="button"
        role="tab"
        id={tabId(base, item.value)}
        data-value={item.value}
        aria-selected={item.value === selected}
        aria-controls={children === undefined ? undefined : panelId(base, item.value)}
        tabindex={item.value === stop ? 0 : -1}
        disabled={item.disabled}
        ><span data-glass-icon="" aria-hidden="true">{@render icon?.(item)}</span><span data-glass-label=""
          >{#if label}{@render label(item)}{:else}{item.label}{/if}</span
        ></button
      >{/each}{/if}
</div>
