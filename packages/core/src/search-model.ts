/*!
 * The ranking and the rows are ported from Liquid Glass UI's GlassSearch (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 * The remote answers and the settled action are not: theirs kept a rejected layer's last answer listed as a
 * match, and emptied the field when an older action settled over newer typing (review 20 and 24).
 */

/**
 * What a search field knows, without a document: how typing is matched and ranked, which rows a query
 * lists, what the best one completes the text to, how the layers that answer later are asked (and their
 * answers kept), and when a chosen result empties the field.
 */

export type SearchItem = {
  /** Identifies the result inside its layer. */
  value: string
  /** The text shown, and what typing is matched against. */
  label: string
  /** A second, quieter line under the label. */
  description?: string
  /** More words typing matches. */
  keywords?: string[]
  disabled?: boolean
}

export type SearchLayer<Item extends SearchItem = SearchItem> = {
  value: string
  /** Names the layer: its droplet's and its chip's accessible name, and the chip's text. */
  label: string
  /** Results known up front. Typing ranks them. */
  items?: Item[]
  /** Results that take a while: called with what was typed, and aborted when it changes. */
  search?: (query: string, signal: AbortSignal) => Promise<Item[]>
}

export type Row<Item extends SearchItem, Layer extends SearchLayer<Item>> = {
  key: string
  item: Item
  layer: Layer
  score: number
}

/** Letters compare without case or accents (ç = c, İ = i), so "sik" finds "Şikâyet". */
export function fold(text: string): string {
  return text
    .normalize('NFKD')
    .replaceAll(/[\u0300-\u036F]/gu, '')
    .replaceAll('ı', 'i')
    .toLowerCase()
}

/** How well a result answers what was typed (folded): 0 = not at all. The start of the label counts most, then the start of a word, then anywhere, then a keyword. */
export function rank(item: SearchItem, typed: string): number {
  if (typed === '') return 1
  const text = fold(item.label)
  if (text.startsWith(typed)) return 5
  if (text.split(/[\s\-_./]+/u).some((word) => word.startsWith(typed))) return 4
  if (text.includes(typed)) return 3
  if (item.keywords?.some((word) => fold(word).includes(typed)) === true) return 2
  return 0
}

/**
 * The rows a query lists: every layer's own items ranked, and what the layers that answered later sent
 * (not filtered again, only ranked, at least 1), the best first, equals in the layers' order, the same
 * result of one layer once. `answered` names every layer that had a row, also one whose rows the limit
 * left out. `chosen`: the one layer the field looks in alone.
 */
export function rowsOf<Item extends SearchItem, Layer extends SearchLayer<Item>>(
  layers: readonly Layer[],
  chosen: Layer | null,
  query: string,
  remote: ReadonlyMap<string, readonly Item[]>,
  limit: number,
): { rows: Row<Item, Layer>[]; answered: Set<Layer> } {
  const typed = fold(query.trim())
  const seen = new Set<string>()
  const found: Row<Item, Layer>[] = []
  for (const layer of layers) {
    if (chosen !== null && layer !== chosen) continue
    const own = (layer.items ?? []).map((item) => ({ item, score: rank(item, typed) }))
    const sent = (remote.get(layer.value) ?? []).map((item) => ({ item, score: Math.max(1, rank(item, typed)) }))
    for (const { item, score } of [...own, ...sent]) {
      const key = `${layer.value}:${item.value}`
      if (score <= 0 || seen.has(key)) continue
      seen.add(key)
      found.push({ key, item, layer, score })
    }
  }
  const best = found.toSorted((a, b) => b.score - a.score)
  return { rows: best.slice(0, Math.max(1, limit)), answered: new Set(found.map((row) => row.layer)) }
}

/** The best match completes what is typed, when its label begins with it (and the text is short): what is left of the label. */
export function completionOf(top: { item: SearchItem } | undefined, query: string): string {
  if (top === undefined || query === '' || query.length >= 32) return ''
  const { label } = top.item
  return label.length > query.length && fold(label.slice(0, query.length)) === fold(query)
    ? label.slice(query.length)
    : ''
}

/**
 * The layers that answer later. Asking again aborts what is still out; what a layer answered stays
 * listed until its next answer arrives (typing does not flicker), but one that fails is dropped: a
 * rejected search is no answer, and the last one's results must not stand as matches for what was typed since.
 */
export class RemoteAnswers<Item extends SearchItem> {
  readonly answers: Map<string, readonly Item[]> = new Map()
  #waiting = 0
  #abort: AbortController | null = null
  readonly #changed: () => void

  constructor(changed: () => void) {
    this.#changed = changed
  }

  /** How many of the layers last asked have not answered yet. */
  get waiting(): number {
    return this.#waiting
  }

  /** Asks every layer that searches for itself (in `only`, when one is chosen) what was typed. */
  ask(layers: readonly SearchLayer<Item>[], query: string, only: string | null): void {
    this.cancel()
    const asked = layers.filter((layer) => layer.search !== undefined && (only === null || layer.value === only))
    if (asked.length === 0) return
    const abort = new AbortController()
    this.#abort = abort
    this.#waiting = asked.length
    for (const layer of asked) {
      const finish = (): void => {
        if (this.#abort !== abort) return
        this.#waiting--
        this.#changed()
      }
      Promise.resolve()
        .then(() => (abort.signal.aborted ? [] : layer.search!(query, abort.signal)))
        .then(
          (items) => {
            if (this.#abort === abort) this.answers.set(layer.value, items)
          },
          () => {
            if (this.#abort === abort) this.answers.delete(layer.value)
          },
        )
        .finally(finish)
    }
    this.#changed()
  }

  /** Nothing is out any more: what was asked is aborted and no answer of it will be taken. */
  cancel(): void {
    this.#abort?.abort()
    this.#abort = null
    this.#waiting = 0
  }

  /** The field is not looking: every answer goes. */
  clear(): void {
    this.cancel()
    if (this.answers.size === 0) return
    this.answers.clear()
    this.#changed()
  }
}

/**
 * A chosen result's action ran: once it has settled the field empties (`empty`), unless something was typed
 * since (`text` is no longer what it was when the action began). A failed action keeps the text. Returns
 * the action's own result.
 */
export function settle(result: unknown, was: string, text: () => string, empty: () => void): unknown {
  Promise.resolve(result).then(
    () => {
      if (text() === was) empty()
    },
    () => {},
  )
  return result
}
