import { createTabBar, type BackdropSource, type GlassTabBarOptions } from '@skylence-ai/liquidglass'
import {
  children,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  splitProps,
  untrack,
  useContext,
  type Accessor,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { give } from './field.ts'
import { useMade } from './made.ts'
import { firstOf, panelId, tabId } from './tab-list.ts'
import { sourceOf, type SourceBackdrop } from './use-glass.ts'

/** One tab of a GlassTabBar. */
export type GlassTabBarItem = {
  /** The tab's value: what `value` and `onValueChange` carry, and what a GlassTabBarPanel is for. */
  value: string
  /** The label under the icon. */
  label: JSX.Element
  /** The icon (an svg or an image), shown at 28 px whatever its own size. */
  icon: JSX.Element
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
}

export type GlassTabBarProps = Omit<ComponentProps<'div'>, 'onChange' | 'children'> & {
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
   * What lies behind the bar: an image, a canvas or an ImageData, a function that returns it, or a CSS selector for the
   * DOM behind it (as `GlassButton` takes it). Left out: the bar is drawn by `glass.css`, and its pill moves without the lens.
   */
  backdrop?: SourceBackdrop | string
  /** How much of the glass's own colour covers what is behind the bar, 0 to 1. Default 0.6. */
  tint?: number | undefined
  /** The backdrop changes by itself: the bar reads it again on every frame. */
  live?: boolean | undefined
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: GlassTabBarOptions['tier']
  /** The bar's panels (GlassTabBarPanel), which come before the bar in the page: each tab with one controls it. */
  children?: JSX.Element
}

type Shared = { id: Accessor<string>; value: Accessor<string | null> }
const Context = createContext<Shared>()

/**
 * A tab bar of glass, after Liquid Glass UI's GlassTabBar: icons over labels in one bar. A press lifts the chosen
 * tab's pill into a lens that follows the pointer along the bar and settles on the tab it is let go over, while the
 * bar swells and stretches after a pointer that leaves it. It is a tab list (the WAI-ARIA tabs pattern: one tab stop,
 * arrows, Home and End, panels the tabs control), controlled (`value` with `onValueChange`) or not (`defaultValue`).
 * Before the glass draws, and where it cannot, `glass.css` draws the bar (`data-glass-tab-bar`) and the pill moves to
 * the chosen tab. Props other than those below go to the bar; `--glass-tab-bar-accent` is the chosen tab's colour.
 */
export function GlassTabBar(props: GlassTabBarProps): JSX.Element {
  // Read once for each change: items written in place make their icons again every time they are read.
  const items = createMemo(() => props.items)
  const [inner, setInner] = createSignal(
    untrack(() => (props.defaultValue === undefined ? firstOf(items()) : props.defaultValue)),
  )
  const selected = createMemo(() => (props.value === undefined ? inner() : props.value))
  const own = `glass-tab-bar-${createUniqueId()}`
  const id = (): string => props.id ?? own
  return (
    <Context.Provider value={{ id, value: selected }}>
      <Bar
        {...props}
        items={items()}
        onValueChange={(next) => {
          if (props.value === undefined) setInner(next)
          props.onValueChange?.(next)
        }}
      />
    </Context.Provider>
  )
}

/** The panels and the bar after them, inside the context the panels read. */
function Bar(props: GlassTabBarProps): JSX.Element {
  const [given, local, rest] = splitProps(
    props,
    ['activation', 'name', 'tint', 'live', 'tier'],
    ['items', 'value', 'defaultValue', 'onValueChange', 'backdrop', 'children', 'ref'],
  )
  const { id, value: selected } = useShared()
  let bar: HTMLDivElement | undefined
  // Solid renders the marks too, so the bar reports a choice and the new value comes back as `selected`.
  const made = useMade(
    () => bar,
    () => ({ ...given, backdrop: sourceOf<BackdropSource | string | null | undefined>(local.backdrop) }),
    (node, now) =>
      createTabBar(node, {
        ...now,
        value: selected(),
        controlled: true,
        onValueChange: (next) => local.onValueChange?.(next),
      }),
  )
  createEffect(() => {
    made()?.select(selected())
  })
  // The one tab stop: the selected tab, else (none is) the first that can be reached.
  const stop = createMemo(() =>
    local.items.some((item) => item.value === selected()) ? selected() : firstOf(local.items),
  )
  const panels = children(() => local.children)
  return (
    <>
      {panels()}
      <div
        {...rest}
        role="tablist"
        aria-orientation="horizontal"
        data-glass=""
        data-glass-tab-bar=""
        ref={(node) => {
          bar = node
          give(local.ref, node)
        }}
      >
        {/* By value, not by item: items written anew for a change of one keep the buttons, and the focus. */}
        <For each={local.items.map((item) => item.value)}>
          {(value) => {
            const item = createMemo<GlassTabBarItem | undefined>(
              (last) => local.items.find((one) => one.value === value) ?? last,
            )
            return (
              <button
                type="button"
                role="tab"
                id={tabId(id(), value)}
                data-value={value}
                aria-selected={value === selected()}
                aria-controls={panels() === undefined || panels() === null ? undefined : panelId(id(), value)}
                tabindex={value === stop() ? 0 : -1}
                disabled={item()?.disabled}
              >
                <span data-glass-icon="" aria-hidden="true">
                  {item()?.icon}
                </span>
                <span data-glass-label="">{item()?.label}</span>
              </button>
            )
          }}
        </For>
        {/* The tabs before a marker: alone in the bar, the last one to go would empty it of what the glass put there. */}
        {null}
      </div>
    </>
  )
}

function useShared(): Shared {
  const shared = useContext(Context)
  if (shared === undefined) throw new Error('GlassTabBarPanel goes inside a GlassTabBar')
  return shared
}

export type GlassTabBarPanelProps = Omit<ComponentProps<'div'>, 'role' | 'id' | 'hidden'> & {
  /** The value of the tab that controls this panel. */
  value: string
}

/** The panel of the tab of this `value`: shown while that tab is selected, and kept, with its state, while another is. Put it inside GlassTabBar. */
export function GlassTabBarPanel(props: GlassTabBarPanelProps): JSX.Element {
  const [local, rest] = splitProps(props, ['value', 'children'])
  const { id, value } = useShared()
  return (
    <div
      tabindex={0}
      {...rest}
      role="tabpanel"
      id={panelId(id(), local.value)}
      aria-labelledby={tabId(id(), local.value)}
      hidden={value() !== local.value}
    >
      {local.children}
    </div>
  )
}
