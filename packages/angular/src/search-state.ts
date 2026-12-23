import { afterNextRender, computed, effect, signal, untracked, type Signal, type TemplateRef } from '@angular/core'
import {
  completionOf,
  composing,
  RemoteAnswers,
  rowsOf,
  settle,
  type Row,
  type SearchItem,
  type SearchLayer,
} from '@skylence-ai/liquidglass'

import { once } from './made.ts'

export type GlassSearchItem = SearchItem & {
  /** The result's icon. Default: its layer's. */
  icon?: TemplateRef<unknown> | undefined
}

export type GlassSearchLayer = SearchLayer<GlassSearchItem> & {
  /** The icon of the layer's droplet, its chip and its results: a template, since it stands in several places at once. */
  icon: TemplateRef<unknown>
}

export type SearchRow = Row<GlassSearchItem, GlassSearchLayer>

type Found = { rows: SearchRow[]; answered: ReadonlySet<GlassSearchLayer> }
const NONE: Found = { rows: [], answered: new Set() }

/** What a search field is given that it keeps in state: the text and the layer, each its owner's or its own. */
export type SearchGiven = {
  layers: Signal<readonly GlassSearchLayer[]>
  limit: Signal<number>
  query: Signal<string | undefined>
  layer: Signal<string | null | undefined>
  defaultQuery: Signal<string>
  defaultLayer: Signal<string | null>
  onQuery: (query: string) => void
  onLayer: (layer: string | null) => void
  act: (item: GlassSearchItem, layer: GlassSearchLayer) => unknown
}

/**
 * The rows a query lists, from the layers' own items and from the layers that answer later (their answers
 * come back through `RemoteAnswers`: a rejected search is dropped, and nothing of a replaced one is taken).
 */
function rowsFor(
  layers: Signal<readonly GlassSearchLayer[]>,
  chosen: Signal<GlassSearchLayer | null>,
  query: Signal<string>,
  limit: Signal<number>,
): { found: Signal<Found>; loading: Signal<boolean>; active: Signal<boolean> } {
  // Counts what the layers sent: the answers are changed in place.
  const version = signal(0)
  const remote = new RemoteAnswers<GlassSearchItem>(() => {
    version.update((count) => count + 1)
  })
  const active = computed(() => query() !== '' || chosen() !== null)
  const only = computed(() => chosen()?.value ?? null)
  // The layers are asked once the field is on the page, never by the server.
  const rendered = signal(false)
  afterNextRender(() => {
    rendered.set(true)
  })
  /** What the layers are to be asked now, and what they were asked last. */
  const wanted = computed(() => ({ on: active(), typed: query(), layer: only() }))
  const asked = signal<object | null>(null)
  effect((onCleanup) => {
    const now = wanted()
    if (!rendered()) return
    if (now.on) {
      const all = untracked(layers)
      untracked(() => {
        remote.ask(all, now.typed, now.layer)
      })
      onCleanup(() => {
        remote.cancel()
      })
    } else remote.clear()
    asked.set(now)
  })
  const found = computed((): Found => {
    version()
    return active() ? rowsOf(layers(), chosen(), query(), remote.answers, limit()) : NONE
  })
  const loading = computed(() => {
    version()
    // A query not asked yet is loading: read between the two, the field would show it as answered by nothing.
    return active() && ((rendered() && asked() !== wanted()) || remote.waiting > 0)
  })
  return { found, loading, active }
}

/** The first enabled row, or the one marked if it is still listed. */
function highlighted(rows: readonly SearchRow[], key: string | null): SearchRow | undefined {
  return (
    rows.find((row) => row.key === key && row.item.disabled !== true) ?? rows.find((row) => row.item.disabled !== true)
  )
}

/** The enabled row `step` places from `from`, wrapping round. */
function moved(rows: readonly SearchRow[], from: SearchRow | undefined, step: 1 | -1): SearchRow | undefined {
  const enabled = rows.filter((row) => row.item.disabled !== true)
  if (enabled.length === 0) return undefined
  const at = from === undefined ? (step === 1 ? -1 : 0) : enabled.indexOf(from)
  return enabled.at((at + step + enabled.length) % enabled.length)
}

export type SearchState = {
  query: Signal<string>
  /** The user typed it. */
  type: (query: string) => void
  chosen: Signal<GlassSearchLayer | null>
  rows: Signal<SearchRow[]>
  chips: Signal<readonly GlassSearchLayer[]>
  loading: Signal<boolean>
  active: Signal<boolean>
  open: Signal<boolean>
  /** The row marked, or the first one that can be chosen. */
  current: Signal<SearchRow | undefined>
  /** What is left of the best match's label after the text. */
  completion: Signal<string>
  mark: (key: string | null) => void
  pick: (layer: string | null) => void
  act: (row: SearchRow) => void
}

/** The text and the layer: the owner's, else what the user made of them, else what they start as. */
function textAndLayer(given: SearchGiven): {
  query: Signal<string>
  chosen: Signal<GlassSearchLayer | null>
  setQuery: (query: string) => void
  setLayer: (layer: string | null) => void
} {
  const ownQuery = signal<string | null>(null)
  const ownLayer = signal<{ value: string | null } | null>(null)
  const startQuery = once(given.defaultQuery)
  const startLayer = once(given.defaultLayer)
  const layer = computed(() => {
    const theirs = given.layer()
    if (theirs !== undefined) return theirs
    const own = ownLayer()
    return own === null ? startLayer() : own.value
  })
  return {
    query: computed(() => given.query() ?? ownQuery() ?? startQuery()),
    chosen: computed(() => given.layers().find((one) => one.value === layer()) ?? null),
    setQuery: (query) => {
      if (given.query() === undefined) ownQuery.set(query)
      given.onQuery(query)
    },
    setLayer: (value) => {
      if (given.layer() === undefined) ownLayer.set({ value })
      given.onLayer(value)
    },
  }
}

/**
 * The state of a search field: its text and layer, the rows they list, the row marked, what the best one completes,
 * and what a press does. Call it in an injection context.
 */
export function searchState(given: SearchGiven, native: () => HTMLInputElement): SearchState {
  const { query, chosen, setQuery, setLayer } = textAndLayer(given)
  // Counts what the user does to the search (types, picks a layer, chooses a result), as theirs does.
  let revision = 0
  const { found, loading, active } = rowsFor(given.layers, chosen, query, given.limit)
  const rows = computed(() => found().rows)
  const open = computed(() => active() && (rows().length > 0 || !loading()))
  const marked = signal<string | null>(null)
  const current = computed(() => highlighted(rows(), marked()))
  return {
    query,
    chosen,
    rows,
    loading,
    active,
    open,
    current,
    chips: computed(() => (chosen() === null ? given.layers().filter((one) => found().answered.has(one)) : [])),
    completion: computed(() => (open() ? completionOf(current(), query()) : '')),
    type: (next) => {
      revision++
      setQuery(next)
    },
    mark: (key) => {
      marked.set(key)
    },
    pick: (next) => {
      revision++
      setLayer(next)
      native().focus()
    },
    act: (row) => {
      if (row.item.disabled === true) return
      // The result is found: the field empties once its action has settled, unless another search was begun since (by
      // the user, or in the `query` it is given).
      revision++
      const search = (): string => `${revision} ${query()}`
      settle(given.act(row.item, row.layer), search(), search, () => {
        setQuery('')
      })
    },
  }
}

/** What the keys do: the arrow keys, Enter, Tab, Escape, Backspace. */
export function searchKey(s: SearchState, native: HTMLInputElement, event: KeyboardEvent): void {
  // (A key of an input method is its own: it chooses, takes or drops a word.)
  if (composing(event)) return
  const { selectionStart, selectionEnd } = native
  const { key } = event
  const text = s.query()
  const best = s.current()
  const atEnd = selectionStart === text.length && selectionEnd === text.length
  const take = (key === 'Tab' && !event.shiftKey) || (key === 'ArrowRight' && atEnd)
  if (s.completion() !== '' && best !== undefined && take) {
    event.preventDefault()
    s.type(best.item.label)
  } else if ((key === 'ArrowDown' || key === 'ArrowUp') && s.open()) {
    event.preventDefault()
    s.mark(moved(s.rows(), best, key === 'ArrowDown' ? 1 : -1)?.key ?? null)
  } else if (key === 'Enter' && s.open() && best !== undefined) {
    event.preventDefault()
    s.act(best)
  } else if (key === 'Backspace' && text === '' && s.chosen() !== null) {
    event.preventDefault()
    s.pick(null)
  } else if (key === 'Escape' && (text !== '' || s.chosen() !== null)) {
    event.preventDefault()
    if (text === '') s.pick(null)
    else s.type('')
  }
}
