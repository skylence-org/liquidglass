import { createTabBar, type GlassTabBarOptions } from '@skylence-ai/liquidglass'
import {
  useContext,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'

import { createShared, isStop, panelId, tabId, useBase, useCoreList, useSelected } from './tab-list.ts'
import { sourceOf, useRefs, type SourceBackdrop } from './use-glass.ts'

/** One tab of a GlassTabBar. */
export type GlassTabBarItem = {
  /** The tab's value: what `value` and `onValueChange` carry, and what a GlassTabBarPanel is for. */
  value: string
  /** The label under the icon. */
  label: ReactNode
  /** The icon (an svg or an image), shown at 28 px whatever its own size. */
  icon: ReactNode
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
}

export type GlassTabBarProps = Omit<ComponentPropsWithoutRef<'div'>, 'defaultValue' | 'onChange' | 'children'> & {
  ref?: Ref<HTMLDivElement> | undefined
  /** The tabs, in order. */
  items: readonly GlassTabBarItem[]
  /** The selected tab's value, for a bar the page owns (with `onValueChange`); null for none. */
  value?: string | null | undefined
  /** The first selected tab's value, for a bar of its own. Default the first tab that is not disabled. */
  defaultValue?: string | null | undefined
  /** Called with the value of the tab the user chose. */
  onValueChange?: ((value: string) => void) | undefined
  /** `automatic` (the default): a tab is selected as it takes focus; `manual`: Enter or Space selects it. */
  activation?: GlassTabBarOptions['activation']
  /** A hidden input of this name submits the value with the form around the bar. */
  name?: string | undefined
  /**
   * What lies behind the bar: an image, a canvas or an ImageData, a ref to it, or a CSS selector for the DOM behind it
   * (as `GlassButton` takes it). Left out: the bar is drawn by `glass.css`, and its pill moves without the lens.
   */
  backdrop?: SourceBackdrop | string
  /** How much of the glass's own colour covers what is behind the bar, 0 to 1. Default 0.6. */
  tint?: number | undefined
  /** The backdrop changes by itself: the bar reads it again on every frame. */
  live?: boolean | undefined
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: GlassTabBarOptions['tier']
  /** The bar's panels (GlassTabBarPanel), which come before the bar in the page: each tab with one controls it. */
  children?: ReactNode
}

const Context = createShared()

/** The core bar on the element React renders. */
function useBar(
  selected: string | null,
  own: ((value: string) => void) | undefined,
  onValueChange: ((value: string) => void) | undefined,
  { backdrop, ...given }: Pick<GlassTabBarProps, 'activation' | 'name' | 'backdrop' | 'tint' | 'live' | 'tier'>,
): RefObject<HTMLDivElement | null> {
  return useCoreList(
    selected,
    own,
    onValueChange,
    (node, owned) => {
      // Read here, not while rendering: a ref to a sibling is only set once React has committed.
      const source = typeof backdrop === 'string' ? backdrop : sourceOf(backdrop)
      return createTabBar(node, { ...given, backdrop: source, ...owned })
    },
    [backdrop, given.activation, given.name, given.tint, given.live, given.tier],
  )
}

/**
 * A tab bar of glass, after Liquid Glass UI's GlassTabBar: icons over labels in one bar. A press lifts the chosen
 * tab's pill into a lens that follows the pointer along the bar and settles on the tab it is let go over, while the
 * bar swells and stretches after a pointer that leaves it. It is a tab list (the WAI-ARIA tabs pattern: one tab stop,
 * arrows, Home and End, panels the tabs control), controlled (`value` with `onValueChange`) or not (`defaultValue`).
 * Before the glass draws, and where it cannot, `glass.css` draws the bar (`data-glass-tab-bar`) and the pill moves to
 * the chosen tab. Props other than those below go to the bar; `--glass-tab-bar-accent` is the chosen tab's colour.
 */
export function GlassTabBar({
  items,
  value,
  defaultValue,
  onValueChange,
  activation,
  name,
  backdrop,
  tint,
  live,
  tier,
  children,
  id,
  ref,
  ...props
}: GlassTabBarProps): ReactElement {
  const base = useBase(id)
  const [selected, setInner, first] = useSelected(items, value, defaultValue)
  const own = value === undefined ? setInner : undefined
  const list = useBar(selected, own, onValueChange, { activation, name, backdrop, tint, live, tier })
  return (
    <Context.Provider value={{ id: base, value: selected }}>
      {children}
      <div
        {...props}
        id={id}
        role="tablist"
        aria-orientation="horizontal"
        data-glass=""
        data-glass-tab-bar=""
        ref={useRefs(list, ref)}
      >
        {items.map((item) => (
          <Tab
            key={item.value}
            item={item}
            id={base}
            selected={item.value === selected}
            stop={isStop(items, selected, item.value, first)}
            panels={children !== undefined && children !== null}
          />
        ))}
      </div>
    </Context.Provider>
  )
}

function Tab({
  item,
  id,
  selected,
  stop,
  panels,
}: {
  item: GlassTabBarItem
  id: string
  selected: boolean
  stop: boolean
  panels: boolean
}): ReactElement {
  return (
    <button
      type="button"
      role="tab"
      id={tabId(id, item.value)}
      data-value={item.value}
      aria-selected={selected}
      aria-controls={panels ? panelId(id, item.value) : undefined}
      tabIndex={stop ? 0 : -1}
      disabled={item.disabled}
    >
      <span data-glass-icon="" aria-hidden="true">
        {item.icon}
      </span>
      <span data-glass-label="">{item.label}</span>
    </button>
  )
}

export type GlassTabBarPanelProps = Omit<ComponentPropsWithoutRef<'div'>, 'role' | 'id' | 'hidden'> & {
  ref?: Ref<HTMLDivElement> | undefined
  /** The value of the tab that controls this panel. */
  value: string
}

/** The panel of the tab of this `value`: shown while that tab is selected, and kept, with its state, while another is. Put it inside GlassTabBar. */
export function GlassTabBarPanel({ value, children, ...props }: GlassTabBarPanelProps): ReactElement {
  const shared = useContext(Context)
  if (shared === null) throw new Error('GlassTabBarPanel goes inside a GlassTabBar')
  return (
    <div
      tabIndex={0}
      {...props}
      role="tabpanel"
      id={panelId(shared.id, value)}
      aria-labelledby={tabId(shared.id, value)}
      hidden={shared.value !== value}
    >
      {children}
    </div>
  )
}
