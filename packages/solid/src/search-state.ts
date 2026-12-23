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
import {
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  untrack,
  type Accessor,
  type Component,
  type Setter,
} from 'solid-js'

export type GlassSearchItem = SearchItem & {
  /** The result's icon: a function that makes it, or a component. Default: its layer's. */
  icon?: Component | undefined
}

export type GlassSearchLayer = SearchLayer<GlassSearchItem> & {
  /** The icon of the layer's droplet, its chip and its results: a function that makes it, or a component, since it stands in several places at once. */
  icon: Component
}

export type SearchRow = Row<GlassSearchItem, GlassSearchLayer>

type Found = { rows: SearchRow[]; answered: ReadonlySet<GlassSearchLayer> }
const NONE: Found = { rows: [], answered: new Set() }

/** What a search field is given that it keeps in state: the text and the layer, each its owner's or its own. */
export type SearchGiven = {
  layers: Accessor<readonly GlassSearchLayer[]>
  limit: Accessor<number>
  query: Accessor<string | undefined>
  layer: Accessor<string | null | undefined>
  defaultQuery: string
  defaultLayer: string | null
  onQuery: (query: string) => void
  onLayer: (layer: string | null) => void
  act: (item: GlassSearchItem, layer: GlassSearchLayer) => unknown
}

/**
 * The rows a query lists, from the layers' own items and from the layers that answer later (their answers
 * come back through `RemoteAnswers`: a rejected search is dropped, and nothing of a replaced one is taken).
 */
function useRows(
  layers: Accessor<readonly GlassSearchLayer[]>,
  chosen: Accessor<GlassSearchLayer | null>,
  query: Accessor<string>,
  limit: Accessor<number>,
): { found: Accessor<Found>; loading: Accessor<boolean>; active: Accessor<boolean> } {
  // Counts what the layers sent: the answers are changed in place.
  const [version, setVersion] = createSignal(0)
  const remote = new RemoteAnswers<GlassSearchItem>(() => {
    setVersion((count) => count + 1)
  })
  const active = createMemo(() => query() !== '' || chosen() !== null)
  const only = createMemo(() => chosen()?.value ?? null)
  // The layers are asked once the field is on the page, never by the server.
  const [mounted, setMounted] = createSignal(false)
  onMount(() => {
    setMounted(true)
  })
  // Asked as the query changes, before anything reads its rows: the field never shows it as answered by nothing.
  const asked = createMemo(() => {
    const [on, typed, layer] = [active(), query(), only()]
    if (!mounted()) return {}
    if (on) {
      remote.ask(untrack(layers), typed, layer)
      onCleanup(() => {
        remote.cancel()
      })
    } else remote.clear()
    return {}
  })
  const found = createMemo<Found>(() => {
    asked()
    version()
    return active() ? rowsOf(layers(), chosen(), query(), remote.answers, limit()) : NONE
  })
  const loading = createMemo(() => {
    asked()
    version()
    return active() && remote.waiting > 0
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
  query: Accessor<string>
  setQuery: (query: string) => void
  chosen: Accessor<GlassSearchLayer | null>
  rows: Accessor<SearchRow[]>
  chips: Accessor<readonly GlassSearchLayer[]>
  loading: Accessor<boolean>
  active: Accessor<boolean>
  open: Accessor<boolean>
  /** The row marked, or the first one that can be chosen. */
  current: Accessor<SearchRow | undefined>
  /** What is left of the best match's label after the text. */
  completion: Accessor<string>
  setMark: Setter<string | null>
  pick: (layer: string | null) => void
  act: (row: SearchRow) => void
  onKeyDown: (event: KeyboardEvent & { currentTarget: HTMLInputElement }) => void
}

/**
 * The state of a search field: its text and layer, the rows they list, the row marked, what the best one completes,
 * and what the keys and a press do (the arrow keys, Enter, Tab, Escape, Backspace).
 */
export function useSearchState(given: SearchGiven, input: Accessor<HTMLInputElement | undefined>): SearchState {
  const [ownQuery, setOwnQuery] = createSignal(given.defaultQuery)
  const [ownLayer, setOwnLayer] = createSignal(given.defaultLayer)
  const query = createMemo(() => given.query() ?? ownQuery())
  const layer = createMemo(() => {
    const theirs = given.layer()
    return theirs === undefined ? ownLayer() : theirs
  })
  // Counts what the user does to the search (types, picks a layer, chooses a result), as theirs does.
  let revision = 0
  const chosen = createMemo(() => given.layers().find((one) => one.value === layer()) ?? null)
  const { found, loading, active } = useRows(given.layers, chosen, query, given.limit)
  const rows = (): SearchRow[] => found().rows
  const chips = createMemo(() => (chosen() === null ? given.layers().filter((one) => found().answered.has(one)) : []))
  const open = createMemo(() => active() && (rows().length > 0 || !loading()))
  const [mark, setMark] = createSignal<string | null>(null)
  const current = createMemo(() => highlighted(rows(), mark()))
  const completion = createMemo(() => (open() ? completionOf(current(), query()) : ''))

  const write = (next: string): void => {
    if (given.query() === undefined) setOwnQuery(next)
    given.onQuery(next)
  }
  const type = (next: string): void => {
    revision++
    write(next)
  }
  const pick = (next: string | null): void => {
    revision++
    if (given.layer() === undefined) setOwnLayer(next)
    given.onLayer(next)
    input()?.focus()
  }
  const act = (row: SearchRow): void => {
    if (row.item.disabled === true) return
    // The result is found: the field empties once its action has settled, unless another search was begun since (by the
    // user, or in the `query` it is given).
    revision++
    const search = (): string => `${revision} ${untrack(query)}`
    const was = search()
    settle(given.act(row.item, row.layer), was, search, () => {
      write('')
    })
  }
  const onKeyDown: SearchState['onKeyDown'] = (event) => {
    // (A key of an input method is its own: it chooses, takes or drops a word.)
    if (composing(event)) return
    const { currentTarget: el, key } = event
    const text = query()
    const best = current()
    const atEnd = el.selectionStart === text.length && el.selectionEnd === text.length
    const take = (key === 'Tab' && !event.shiftKey) || (key === 'ArrowRight' && atEnd)
    if (completion() !== '' && best !== undefined && take) {
      event.preventDefault()
      type(best.item.label)
    } else if ((key === 'ArrowDown' || key === 'ArrowUp') && open()) {
      event.preventDefault()
      setMark(moved(rows(), best, key === 'ArrowDown' ? 1 : -1)?.key ?? null)
    } else if (key === 'Enter' && open() && best !== undefined) {
      event.preventDefault()
      act(best)
    } else if (key === 'Backspace' && text === '' && chosen() !== null) {
      event.preventDefault()
      pick(null)
    } else if (key === 'Escape' && (text !== '' || chosen() !== null)) {
      event.preventDefault()
      if (text === '') pick(null)
      else type('')
    }
  }
  return {
    query,
    setQuery: type,
    chosen,
    rows,
    chips,
    loading,
    active,
    open,
    current,
    completion,
    setMark,
    pick,
    act,
    onKeyDown,
  }
}
