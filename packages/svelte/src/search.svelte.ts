import { completionOf, composing, RemoteAnswers, rowsOf, settle, type Row } from '@skylence-ai/liquidglass'
import { untrack } from 'svelte'

import type { GlassSearchItem, GlassSearchLayer } from './composites.js'

export type SearchRow = Row<GlassSearchItem, GlassSearchLayer>
type Found = { rows: SearchRow[]; answered: ReadonlySet<GlassSearchLayer> }
const NONE: Found = { rows: [], answered: new Set() }

/** What a search field is given, as it is now: the text and the layer are bound or its own. */
export type SearchGiven = {
  layers(): readonly GlassSearchLayer[]
  limit(): number
  query(): string
  setQuery(query: string): void
  layer(): string | null
  setLayer(layer: string | null): void
  act(item: GlassSearchItem, layer: GlassSearchLayer): unknown
  input(): HTMLInputElement | null
}

/** The first enabled row, or the one marked if it is still listed. */
const highlighted = (rows: readonly SearchRow[], key: string | null): SearchRow | undefined =>
  rows.find((row) => row.key === key && row.item.disabled !== true) ?? rows.find((row) => row.item.disabled !== true)

/** The enabled row `step` places from `from`, wrapping round. */
function moved(rows: readonly SearchRow[], from: SearchRow | undefined, step: 1 | -1): SearchRow | undefined {
  const enabled = rows.filter((row) => row.item.disabled !== true)
  if (enabled.length === 0) return undefined
  const at = from === undefined ? (step === 1 ? -1 : 0) : enabled.indexOf(from)
  return enabled.at((at + step + enabled.length) % enabled.length)
}

/**
 * The state of a search field: the rows its text and layer list, the row marked, what the best one completes, and
 * what the keys and a press do (the arrow keys, Enter, Tab, Escape, Backspace). Make it while a component is set up.
 */
export class SearchState {
  readonly #given: SearchGiven
  /** What the layers that search for themselves have sent. The answers are changed in place, so each change is another object. */
  #sent = $state.raw<{ answers: RemoteAnswers<GlassSearchItem>['answers']; waiting: number }>({
    answers: new Map(),
    waiting: 0,
  })
  readonly #remote = new RemoteAnswers<GlassSearchItem>(() => {
    this.#take()
  })
  #marked = $state<string | null>(null)
  /** Counts what the user does to the search (types, picks a layer, chooses a result). */
  #revision = 0

  readonly chosen = $derived.by(() => this.#given.layers().find((layer) => layer.value === this.#given.layer()) ?? null)
  readonly active = $derived.by(() => this.#given.query() !== '' || this.chosen !== null)
  readonly loading = $derived.by(() => this.active && this.#sent.waiting > 0)
  readonly #found = $derived.by<Found>(() => {
    const { answers } = this.#sent
    if (!this.active) return NONE
    return rowsOf(this.#given.layers(), this.chosen, this.#given.query(), answers, this.#given.limit())
  })
  readonly rows = $derived.by(() => this.#found.rows)
  /** The layers that answered, while none is chosen. */
  readonly chips = $derived.by(() =>
    this.chosen === null ? this.#given.layers().filter((layer) => this.#found.answered.has(layer)) : [],
  )
  readonly open = $derived.by(() => this.active && (this.rows.length > 0 || !this.loading))
  /** The row marked, or the first one that can be chosen. */
  readonly current = $derived.by(() => highlighted(this.rows, this.#marked))
  /** What is left of the best match's label after the text. */
  readonly completion = $derived.by(() => (this.open ? completionOf(this.current, this.#given.query()) : ''))

  constructor(given: SearchGiven) {
    this.#given = given
    const only = $derived(this.chosen?.value ?? null)
    // Asked before the page is written, so the field never shows a text as answered by nothing.
    $effect.pre(() => {
      const [query, one, active] = [given.query(), only, this.active]
      untrack(() => {
        if (active) this.#remote.ask(given.layers(), query, one)
        else this.#remote.clear()
        this.#take()
      })
      return () => {
        this.#remote.cancel()
      }
    })
  }

  type(query: string): void {
    this.#revision++
    this.#given.setQuery(query)
  }

  mark(row: SearchRow): void {
    if (row.item.disabled !== true) this.#marked = row.key
  }

  pick(layer: string | null): void {
    this.#revision++
    this.#given.setLayer(layer)
    this.#given.input()?.focus()
  }

  act(row: SearchRow): void {
    if (row.item.disabled === true) return
    // The result is found: the field empties once its action has settled, unless another search was begun since (by the
    // user, or in the `query` it is given).
    this.#revision++
    const search = (): string => `${this.#revision} ${this.#given.query()}`
    settle(this.#given.act(row.item, row.layer), search(), search, () => {
      this.#given.setQuery('')
    })
  }

  /** Answers a key of the field's; one that is the input's own is left to it. */
  key(event: KeyboardEvent): void {
    // (A key of an input method is its own: it chooses, takes or drops a word.)
    if (composing(event)) return
    if (this.#completes(event) || this.#moves(event) || this.#runs(event) || this.#leaves(event)) event.preventDefault()
  }

  /** Tab, and the right arrow at the end of the text, take the completion. */
  #completes({ key, shiftKey }: KeyboardEvent): boolean {
    const [input, row] = [this.#given.input(), this.current]
    const end = this.#given.query().length
    const atEnd = input?.selectionStart === end && input.selectionEnd === end
    if (!((key === 'Tab' && !shiftKey) || (key === 'ArrowRight' && atEnd))) return false
    if (this.completion === '' || row === undefined) return false
    this.type(row.item.label)
    return true
  }

  #moves({ key }: KeyboardEvent): boolean {
    if (!this.open || (key !== 'ArrowDown' && key !== 'ArrowUp')) return false
    this.#marked = moved(this.rows, this.current, key === 'ArrowDown' ? 1 : -1)?.key ?? null
    return true
  }

  #runs({ key }: KeyboardEvent): boolean {
    if (key !== 'Enter' || !this.open || this.current === undefined) return false
    this.act(this.current)
    return true
  }

  /** Escape empties the field, then lets its layer go; Backspace lets it go from the empty field. */
  #leaves({ key }: KeyboardEvent): boolean {
    const typed = this.#given.query() !== ''
    if (key === 'Escape' && typed) {
      this.type('')
      return true
    }
    if ((key !== 'Escape' && key !== 'Backspace') || typed || this.chosen === null) return false
    this.pick(null)
    return true
  }

  #take(): void {
    this.#sent = { answers: this.#remote.answers, waiting: this.#remote.waiting }
  }
}
