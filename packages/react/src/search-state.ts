import { completionOf, composing, settle } from '@skylence-ai/liquidglass'
import { useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'

import { useControlled, useRows, type GlassSearchItem, type GlassSearchLayer, type SearchRow } from './search-hooks.ts'

/** What a search field is given that it keeps in state: the text and the layer, each yours or its own. */
export type SearchStateProps = {
  layers: readonly GlassSearchLayer[]
  limit: number
  onAction: ((item: GlassSearchItem, layer: GlassSearchLayer) => unknown) | undefined
  query: string | undefined
  defaultQuery: string
  onQueryChange: ((query: string) => void) | undefined
  layer: string | null | undefined
  defaultLayer: string | null
  onLayerChange: ((layer: string | null) => void) | undefined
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
  query: string
  setQuery: (query: string) => void
  chosen: GlassSearchLayer | null
  rows: SearchRow[]
  chips: readonly GlassSearchLayer[]
  loading: boolean
  active: boolean
  open: boolean
  /** The row marked, or the first one that can be chosen. */
  current: SearchRow | undefined
  /** What is left of the best match's label after the text. */
  completion: string
  input: RefObject<HTMLInputElement | null>
  setMark: (key: string | null) => void
  pick: (layer: string | null) => void
  act: (row: SearchRow) => void
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void
}

/**
 * The state of a search field: its text and layer, the rows they list, the row marked, what the best one completes,
 * and what the keys and a press do (the arrow keys, Enter, Tab, Escape, Backspace).
 */
export function useSearchState(props: SearchStateProps): SearchState {
  const { layers, limit, onAction } = props
  const [query, setQuery] = useControlled(props.query, props.defaultQuery, props.onQueryChange)
  const [layer, setLayer] = useControlled(props.layer, props.defaultLayer, props.onLayerChange)
  const typed = useRef(query)
  typed.current = query
  // Counts what the user does to the search (types, picks a layer, chooses a result), as theirs does.
  const revision = useRef(0)
  const input: RefObject<HTMLInputElement | null> = useRef(null)
  const chosen = layers.find((l) => l.value === layer) ?? null
  const { rows, answered, loading, active } = useRows(layers, chosen, query, limit)
  const chips = useMemo(
    () => (chosen === null ? layers.filter((l) => answered.has(l)) : []),
    [chosen, layers, answered],
  )
  const open = active && (rows.length > 0 || !loading)
  const [mark, setMark] = useState<string | null>(null)
  const current = highlighted(rows, mark)
  const completion = open ? completionOf(current, query) : ''

  const type = (next: string): void => {
    revision.current++
    setQuery(next)
  }
  const pick = (next: string | null): void => {
    revision.current++
    setLayer(next)
    input.current?.focus()
  }
  const act = (row: SearchRow): void => {
    if (row.item.disabled === true) return
    // The result is found: the field empties once its action has settled, unless another search was begun since (by the
    // user, or in the `query` it is given).
    revision.current++
    const search = (): string => `${revision.current} ${typed.current}`
    const was = search()
    settle(onAction?.(row.item, row.layer), was, search, () => {
      setQuery('')
    })
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>): void => {
    // (A key of an input method is its own: it chooses, takes or drops a word.)
    if (composing(e.nativeEvent)) return
    const el = e.currentTarget
    const atEnd = el.selectionStart === query.length && el.selectionEnd === query.length
    const take = (e.key === 'Tab' && !e.shiftKey) || (e.key === 'ArrowRight' && atEnd)
    if (completion !== '' && current !== undefined && take) {
      e.preventDefault()
      type(current.item.label)
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && open) {
      e.preventDefault()
      setMark(moved(rows, current, e.key === 'ArrowDown' ? 1 : -1)?.key ?? null)
    } else if (e.key === 'Enter' && open && current !== undefined) {
      e.preventDefault()
      act(current)
    } else if (e.key === 'Backspace' && query === '' && chosen !== null) {
      e.preventDefault()
      pick(null)
    } else if (e.key === 'Escape' && (query !== '' || chosen !== null)) {
      e.preventDefault()
      if (query === '') pick(null)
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
    setMark,
    pick,
    act,
    onKeyDown,
  }
}
