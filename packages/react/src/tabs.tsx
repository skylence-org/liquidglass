import { createTabs, type GlassTabs as CoreTabs, type GlassTabsOptions } from '@skylence-ai/liquidglass'
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'

import { useRefs } from './use-glass.ts'

/** One tab of a GlassTabs. */
export type GlassTabOption = {
  /** The tab's value: what `value` and `onValueChange` carry, and what a GlassTabPanel is for. */
  value: string
  /** The label. */
  label?: ReactNode
  /** An icon before the label (an svg or an element holding one). */
  icon?: ReactNode
  /** A tab that cannot be chosen, and that the arrow keys skip. */
  disabled?: boolean | undefined
  /** The tab's accessible name when its label is only an icon. */
  'aria-label'?: string | undefined
}

export type GlassTabsProps = Omit<ComponentPropsWithoutRef<'div'>, 'defaultValue' | 'onChange' | 'children'> & {
  ref?: Ref<HTMLDivElement> | undefined
  /** The tabs, in order. */
  options: readonly GlassTabOption[]
  /** The selected tab's value, for tabs the page owns (with `onValueChange`); null for none. */
  value?: string | null | undefined
  /** The first selected tab's value, for tabs of their own. Default the first tab that is not disabled. */
  defaultValue?: string | null | undefined
  /** Called with the value of the tab the user chose. */
  onValueChange?: ((value: string) => void) | undefined
  /** `horizontal`: left and right arrows; `vertical`: up and down. Left out: as the tabs lie on the page. */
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
  children?: ReactNode
}

type Shared = { id: string; value: string | null }
const Context = createContext<Shared | null>(null)

/** Whether this tab is the tab stop: the selected one, else (none is) the first that can be reached. */
const isStop = (
  options: readonly GlassTabOption[],
  selected: string | null,
  value: string,
  first: string | null,
): boolean => (options.some((o) => o.value === selected) ? value === selected : value === first)

const slug = (value: string): string => encodeURIComponent(value).replaceAll('%', '_')
const tabId = (id: string, value: string): string => `${id}-tab-${slug(value)}`
const panelId = (id: string, value: string): string => `${id}-panel-${slug(value)}`

/**
 * The core tabs on a tab list that React renders: React owns the value (it renders the marks too), so
 * the tabs report a choice and the new value comes back as `selected`.
 */
function useCoreTabs(
  selected: string | null,
  own: ((value: string) => void) | undefined,
  onValueChange: ((value: string) => void) | undefined,
  options: GlassTabsOptions,
): RefObject<HTMLDivElement | null> {
  const list = useRef<HTMLDivElement | null>(null)
  const made = useRef<CoreTabs | null>(null)
  const latest = useRef({ selected, own, onValueChange })
  latest.current = { selected, own, onValueChange }
  const { orientation, activation, name, size, tier } = options
  useEffect(() => {
    const node = list.current
    const tabs =
      node === null
        ? null
        : createTabs(node, {
            ...options,
            value: latest.current.selected,
            controlled: true,
            onValueChange: (next) => {
              latest.current.own?.(next)
              latest.current.onValueChange?.(next)
            },
          })
    made.current = tabs
    return () => {
      made.current = null
      tabs?.destroy()
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `options` is made of exactly these.
  }, [orientation, activation, name, size, tier])
  useEffect(() => {
    made.current?.select(selected)
  }, [selected])
  return list
}

/** The ids' base: the tab list's own `id`, else one React makes. */
function useBase(id: string | undefined): string {
  const own = useId()
  return id ?? own
}

/** The selected value: the page's (`value`) or the tabs' own, starting at `defaultValue` or the first tab that can be reached. */
function useSelected(
  options: readonly GlassTabOption[],
  value: string | null | undefined,
  defaultValue: string | null | undefined,
): [string | null, (value: string) => void, string | null] {
  const first = options.find((o) => o.disabled !== true)?.value ?? null
  const [inner, setInner] = useState<string | null>(defaultValue === undefined ? first : defaultValue)
  return [value === undefined ? inner : value, setInner, first]
}

/**
 * Tabs made of glass, after Liquid Glass UI's GlassTabs: a tab list (the WAI-ARIA tabs pattern: one
 * tab stop, arrows, Home and End, panels the tabs control) whose selection is a pill the glass
 * slides to the chosen tab as a lens, once it can (WebGL2); before that, and where it cannot,
 * `glass.css` draws the track and the pill (`data-glass-tabs`). Use it controlled (`value` with
 * `onValueChange`) or not (`defaultValue`). Props other than those below go to the tab list. Put
 * the panels, GlassTabPanel, inside it.
 */
export function GlassTabs({
  options,
  value,
  defaultValue,
  onValueChange,
  orientation,
  activation,
  name,
  size = 'md',
  tier,
  children,
  id,
  ref,
  ...props
}: GlassTabsProps): ReactElement {
  const base = useBase(id)
  const [selected, setInner, first] = useSelected(options, value, defaultValue)
  const own = value === undefined ? setInner : undefined
  const list = useCoreTabs(selected, own, onValueChange, { orientation, activation, name, size, tier })
  return (
    <Context.Provider value={{ id: base, value: selected }}>
      <div
        {...props}
        id={id}
        role="tablist"
        aria-orientation={orientation}
        data-glass-tabs=""
        data-glass-size={size}
        data-orientation={orientation}
        ref={useRefs(list, ref)}
      >
        {options.map((option) => (
          <Tab
            key={option.value}
            option={option}
            id={base}
            selected={option.value === selected}
            stop={isStop(options, selected, option.value, first)}
            panels={children !== undefined && children !== null}
          />
        ))}
      </div>
      {children}
    </Context.Provider>
  )
}

function Tab({
  option,
  id,
  selected,
  stop,
  panels,
}: {
  option: GlassTabOption
  id: string
  selected: boolean
  stop: boolean
  panels: boolean
}): ReactElement {
  return (
    <button
      type="button"
      role="tab"
      id={tabId(id, option.value)}
      data-value={option.value}
      aria-selected={selected}
      aria-controls={panels ? panelId(id, option.value) : undefined}
      aria-label={option['aria-label']}
      tabIndex={stop ? 0 : -1}
      disabled={option.disabled}
    >
      {option.icon}
      {option.label}
    </button>
  )
}

export type GlassTabPanelProps = Omit<ComponentPropsWithoutRef<'div'>, 'role' | 'id' | 'hidden'> & {
  ref?: Ref<HTMLDivElement> | undefined
  /** The value of the tab that controls this panel. */
  value: string
}

/** The panel of the tab of this `value`: shown while that tab is selected. Put it inside GlassTabs. */
export function GlassTabPanel({ value, children, ...props }: GlassTabPanelProps): ReactElement {
  const shared = useContext(Context)
  if (shared === null) throw new Error('GlassTabPanel goes inside a GlassTabs')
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
