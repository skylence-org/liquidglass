import type { GlassTabs as CoreTabs } from '@skylence-ai/liquidglass'
import { createContext, useEffect, useId, useRef, useState, type Context, type RefObject } from 'react'

/** What GlassTabs and GlassTabBar share: the value of a tab list, the ids that tie its tabs to their panels, and the core's tabs on it. */

/** A tab, as the list itself knows it. */
export type ListTab = { value: string; disabled?: boolean | undefined }

/** What a panel reads of the list it belongs to. */
export type Shared = { id: string; value: string | null }
export const createShared = (): Context<Shared | null> => createContext<Shared | null>(null)

/** Whether this tab is the tab stop: the selected one, else (none is) the first that can be reached. */
export const isStop = (
  options: readonly ListTab[],
  selected: string | null,
  value: string,
  first: string | null,
): boolean => (options.some((o) => o.value === selected) ? value === selected : value === first)

const slug = (value: string): string => encodeURIComponent(value).replaceAll('%', '_')
export const tabId = (id: string, value: string): string => `${id}-tab-${slug(value)}`
export const panelId = (id: string, value: string): string => `${id}-panel-${slug(value)}`

/** What every list gives the core: its value, which React owns (it renders the marks too), and what hears a choice. */
export type Owned = { value: string | null; controlled: true; onValueChange: (value: string) => void }

/**
 * The core tabs on a tab list that React renders: the tabs report a choice, and the new value comes back as
 * `selected`. `make` runs once the list has mounted, and again when one of `given` (always as many) changes.
 */
export function useCoreList(
  selected: string | null,
  own: ((value: string) => void) | undefined,
  onValueChange: ((value: string) => void) | undefined,
  make: (node: HTMLDivElement, owned: Owned) => CoreTabs,
  given: readonly unknown[],
): RefObject<HTMLDivElement | null> {
  const list = useRef<HTMLDivElement | null>(null)
  const made = useRef<Pick<CoreTabs, 'select' | 'destroy'> | null>(null)
  const latest = useRef({ selected, own, onValueChange, make })
  latest.current = { selected, own, onValueChange, make }
  useEffect(() => {
    const node = list.current
    const tabs =
      node === null
        ? null
        : latest.current.make(node, {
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
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- `make` closes over exactly these.
  }, [...given])
  useEffect(() => {
    made.current?.select(selected)
  }, [selected])
  return list
}

/** The ids' base: the tab list's own `id`, else one React makes. */
export function useBase(id: string | undefined): string {
  const own = useId()
  return id ?? own
}

/** The selected value: the page's (`value`) or the tabs' own, starting at `defaultValue` or the first tab that can be reached. */
export function useSelected(
  options: readonly ListTab[],
  value: string | null | undefined,
  defaultValue: string | null | undefined,
): [string | null, (value: string) => void, string | null] {
  const first = options.find((o) => o.disabled !== true)?.value ?? null
  const [inner, setInner] = useState<string | null>(defaultValue === undefined ? first : defaultValue)
  return [value === undefined ? inner : value, setInner, first]
}
