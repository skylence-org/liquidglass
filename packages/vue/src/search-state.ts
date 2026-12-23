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
import { computed, onMounted, shallowRef, watch, type ComputedRef, type Ref, type ShallowRef } from 'vue'

export type GlassSearchItem = SearchItem
export type GlassSearchLayer = SearchLayer
export type SearchRow = Row<GlassSearchItem, GlassSearchLayer>

type Found = { rows: SearchRow[]; answered: ReadonlySet<GlassSearchLayer> }
const NONE: Found = { rows: [], answered: new Set() }

/** What a search field is given that it keeps in state: the text and the layer, each its owner's or its own. */
export type SearchGiven = {
  layers: () => readonly GlassSearchLayer[]
  limit: () => number
  query: () => string | undefined
  layer: () => string | null | undefined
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
  layers: () => readonly GlassSearchLayer[],
  chosen: ComputedRef<GlassSearchLayer | null>,
  query: ComputedRef<string>,
  limit: () => number,
): { found: ComputedRef<Found>; loading: ComputedRef<boolean>; active: ComputedRef<boolean> } {
  // Counts what the layers sent: the answers are changed in place.
  const version = shallowRef(0)
  const remote = new RemoteAnswers<GlassSearchItem>(() => {
    version.value++
  })
  const active = computed(() => query.value !== '' || chosen.value !== null)
  onMounted(() => {
    // Asked before the render the query is for, so the field never shows it as answered by nothing.
    watch(
      [active, query, () => chosen.value?.value ?? null] as const,
      ([on, typed, only], _old, onCleanup) => {
        if (!on) {
          remote.clear()
          return
        }
        remote.ask(layers(), typed, only)
        onCleanup(() => {
          remote.cancel()
        })
      },
      { immediate: true },
    )
  })
  const found = computed<Found>(() => {
    // oxlint-disable-next-line no-unused-expressions -- hangs the rows on what came in.
    version.value
    return active.value ? rowsOf(layers(), chosen.value, query.value, remote.answers, limit()) : NONE
  })
  const loading = computed(() => version.value >= 0 && active.value && remote.waiting > 0)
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
  query: ComputedRef<string>
  setQuery: (query: string) => void
  chosen: ComputedRef<GlassSearchLayer | null>
  rows: ComputedRef<SearchRow[]>
  chips: ComputedRef<readonly GlassSearchLayer[]>
  loading: ComputedRef<boolean>
  active: ComputedRef<boolean>
  open: ComputedRef<boolean>
  /** The row marked, or the first one that can be chosen. */
  current: ComputedRef<SearchRow | undefined>
  /** What is left of the best match's label after the text. */
  completion: ComputedRef<string>
  input: ShallowRef<HTMLInputElement | null>
  mark: Ref<string | null>
  pick: (layer: string | null) => void
  act: (row: SearchRow) => void
  onKeydown: (event: KeyboardEvent) => void
}

/**
 * The state of a search field: its text and layer, the rows they list, the row marked, what the best one completes,
 * and what the keys and a press do (the arrow keys, Enter, Tab, Escape, Backspace).
 */
export function useSearchState(given: SearchGiven): SearchState {
  const ownQuery = shallowRef(given.defaultQuery)
  const ownLayer = shallowRef(given.defaultLayer)
  const query = computed(() => given.query() ?? ownQuery.value)
  const layer = computed(() => {
    const theirs = given.layer()
    return theirs === undefined ? ownLayer.value : theirs
  })
  // Counts what the user does to the search (types, picks a layer, chooses a result), as theirs does.
  let revision = 0
  const input = shallowRef<HTMLInputElement | null>(null)
  const chosen = computed(() => given.layers().find((l) => l.value === layer.value) ?? null)
  const { found, loading, active } = useRows(given.layers, chosen, query, given.limit)
  const rows = computed(() => found.value.rows)
  const chips = computed(() => (chosen.value === null ? given.layers().filter((l) => found.value.answered.has(l)) : []))
  const open = computed(() => active.value && (rows.value.length > 0 || !loading.value))
  const mark = shallowRef<string | null>(null)
  const current = computed(() => highlighted(rows.value, mark.value))
  const completion = computed(() => (open.value ? completionOf(current.value, query.value) : ''))

  const write = (next: string): void => {
    if (given.query() === undefined) ownQuery.value = next
    given.onQuery(next)
  }
  const type = (next: string): void => {
    revision++
    write(next)
  }
  const pick = (next: string | null): void => {
    revision++
    if (given.layer() === undefined) ownLayer.value = next
    given.onLayer(next)
    input.value?.focus()
  }
  const act = (row: SearchRow): void => {
    if (row.item.disabled === true) return
    // The result is found: the field empties once its action has settled, unless another search was begun since (by the
    // user, or in the `query` it is given).
    revision++
    const search = (): string => `${revision} ${query.value}`
    const was = search()
    settle(given.act(row.item, row.layer), was, search, () => {
      write('')
    })
  }
  const onKeydown = (event: KeyboardEvent): void => {
    const el = event.currentTarget
    // (A key of an input method is its own: it chooses, takes or drops a word.)
    if (!(el instanceof HTMLInputElement) || composing(event)) return
    const text = query.value
    const { key } = event
    const best = current.value
    const atEnd = el.selectionStart === text.length && el.selectionEnd === text.length
    const take = (key === 'Tab' && !event.shiftKey) || (key === 'ArrowRight' && atEnd)
    if (completion.value !== '' && best !== undefined && take) {
      event.preventDefault()
      type(best.item.label)
    } else if ((key === 'ArrowDown' || key === 'ArrowUp') && open.value) {
      event.preventDefault()
      mark.value = moved(rows.value, best, key === 'ArrowDown' ? 1 : -1)?.key ?? null
    } else if (key === 'Enter' && open.value && best !== undefined) {
      event.preventDefault()
      act(best)
    } else if (key === 'Backspace' && text === '' && chosen.value !== null) {
      event.preventDefault()
      pick(null)
    } else if (key === 'Escape' && (text !== '' || chosen.value !== null)) {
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
    input,
    mark,
    pick,
    act,
    onKeydown,
  }
}
