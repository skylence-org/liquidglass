import { getContext, setContext } from 'svelte'

import type { GlassTabOption } from './types.js'

/** What the panels of a GlassTabs read of it: the start of its ids and the selected value. */
type Shared = { readonly id: string; readonly value: string | null }
const KEY = Symbol('GlassTabs')

export function shareTabs(shared: Shared): void {
  setContext(KEY, shared)
}

export function tabsAround(): Shared {
  const shared = getContext<Shared | undefined>(KEY)
  if (shared === undefined) throw new Error('GlassTabPanel goes inside a GlassTabs')
  return shared
}

const slug = (value: string): string => encodeURIComponent(value).replaceAll('%', '_')
export const tabId = (id: string, value: string): string => `${id}-tab-${slug(value)}`
export const panelId = (id: string, value: string): string => `${id}-panel-${slug(value)}`

/** The first tab that can be reached. */
export const firstOf = (options: readonly GlassTabOption[]): string | null =>
  options.find((option) => option.disabled !== true)?.value ?? null
