import { createTabs, type GlassTabsOptions } from '@skylence-ai/liquidglass'
import {
  children,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  mergeProps,
  splitProps,
  untrack,
  useContext,
  type Accessor,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { give } from './field.ts'
import { useMade } from './made.ts'

/** One tab of a GlassTabs. */
export type GlassTabOption = {
  /** The tab's value: what `value` and `onValueChange` carry, and what a GlassTabPanel is for. */
  value: string
  /** The label. */
  label?: JSX.Element
  /** An icon before the label (an svg or an element holding one). */
  icon?: JSX.Element
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
  /** The tab's accessible name when its label is only an icon. */
  'aria-label'?: string | undefined
}

export type GlassTabsProps = Omit<ComponentProps<'div'>, 'onChange' | 'children'> & {
  /** The tabs, in order. */
  options: readonly GlassTabOption[]
  /** The selected tab's value, for tabs the page owns (with `onValueChange`); null for none. */
  value?: string | null | undefined
  /** The first selected tab's value, for tabs of their own. Default the first tab that is not disabled. */
  defaultValue?: string | null | undefined
  /** Called with the value of the tab the user chose. */
  onValueChange?: ((value: string) => void) | undefined
  /** `horizontal` (the default): left and right arrows; `vertical`: up and down. */
  orientation?: GlassTabsOptions['orientation']
  /** `automatic` (the default): a tab is selected as it takes focus; `manual`: Enter or Space selects it. */
  activation?: GlassTabsOptions['activation']
  /** A hidden input of this name submits the value with the form around the tabs. */
  name?: string | undefined
  /** The track's size: `sm`, `md` (the default) or `lg`. */
  size?: GlassTabsOptions['size']
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: GlassTabsOptions['tier']
  /** The tabs' panels (GlassTabPanel), which follow the tab list: each tab with one controls it. */
  children?: JSX.Element
}

type Shared = { id: Accessor<string>; value: Accessor<string | null> }
const Context = createContext<Shared>()

const slug = (value: string): string => encodeURIComponent(value).replaceAll('%', '_')
const tabId = (id: string, value: string): string => `${id}-tab-${slug(value)}`
const panelId = (id: string, value: string): string => `${id}-panel-${slug(value)}`

const firstOf = (options: readonly GlassTabOption[]): string | null =>
  options.find((option) => option.disabled !== true)?.value ?? null

/**
 * Tabs made of glass, after Liquid Glass UI's GlassTabs: a tab list (the WAI-ARIA tabs pattern: one
 * tab stop, arrows, Home and End, panels the tabs control) whose selection is a pill the glass
 * slides to the chosen tab as a lens, once it can (WebGL2); before that, and where it cannot,
 * `glass.css` draws the track and the pill (`data-glass-tabs`). Use it controlled (`value` with
 * `onValueChange`) or not (`defaultValue`). Props other than those below go to the tab list. Put
 * the panels, GlassTabPanel, inside it.
 */
export function GlassTabs(props: GlassTabsProps): JSX.Element {
  // Read once for each change: options written in place make their icons again every time they are read.
  const options = createMemo(() => props.options)
  const [inner, setInner] = createSignal(
    untrack(() => (props.defaultValue === undefined ? firstOf(options()) : props.defaultValue)),
  )
  const selected = createMemo(() => (props.value === undefined ? inner() : props.value))
  const own = `glass-tabs-${createUniqueId()}`
  const id = (): string => props.id ?? own
  return (
    <Context.Provider value={{ id, value: selected }}>
      <TabList
        {...props}
        options={options()}
        onValueChange={(next) => {
          if (props.value === undefined) setInner(next)
          props.onValueChange?.(next)
        }}
      />
    </Context.Provider>
  )
}

/** The tab list and the panels after it, inside the context the panels read. */
function TabList(props: GlassTabsProps): JSX.Element {
  const [given, local, rest] = splitProps(
    mergeProps({ orientation: 'horizontal', size: 'md' } as const, props),
    ['orientation', 'activation', 'name', 'size', 'tier'],
    ['options', 'value', 'defaultValue', 'onValueChange', 'children', 'ref'],
  )
  const { id, value: selected } = useShared()
  let list: HTMLDivElement | undefined
  // Solid renders the marks too, so the tabs report a choice and the new value comes back as `selected`.
  const made = useMade(
    () => list,
    () => ({ ...given }),
    (node, now) =>
      createTabs(node, {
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
    local.options.some((option) => option.value === selected()) ? selected() : firstOf(local.options),
  )
  const panels = children(() => local.children)
  return (
    <>
      <div
        {...rest}
        role="tablist"
        aria-orientation={given.orientation}
        data-glass-tabs=""
        data-glass-size={given.size}
        data-orientation={given.orientation}
        ref={(node) => {
          list = node
          give(local.ref, node)
        }}
      >
        {/* By value, not by option: options written anew for a change of one keep the buttons, and the focus. */}
        <For each={local.options.map((option) => option.value)}>
          {(value) => {
            const option = createMemo<GlassTabOption>(
              (last) => local.options.find((one) => one.value === value) ?? last,
              { value },
            )
            return (
              <button
                type="button"
                role="tab"
                id={tabId(id(), value)}
                data-value={value}
                aria-selected={value === selected()}
                aria-controls={panels() === undefined || panels() === null ? undefined : panelId(id(), value)}
                aria-label={option()['aria-label']}
                tabindex={value === stop() ? 0 : -1}
                disabled={option().disabled}
              >
                {option().icon}
                {option().label}
              </button>
            )
          }}
        </For>
        {/* The tabs before a marker: alone in the list, the last one to go would empty it of what the glass put there. */}
        {null}
      </div>
      {panels()}
    </>
  )
}

function useShared(): Shared {
  const shared = useContext(Context)
  if (shared === undefined) throw new Error('GlassTabPanel goes inside a GlassTabs')
  return shared
}

export type GlassTabPanelProps = Omit<ComponentProps<'div'>, 'role' | 'id' | 'hidden'> & {
  /** The value of the tab that controls this panel. */
  value: string
}

/** The panel of the tab of this `value`: shown while that tab is selected. Put it inside GlassTabs. */
export function GlassTabPanel(props: GlassTabPanelProps): JSX.Element {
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
