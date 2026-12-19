/** What the keys do in a list of items (a menu, a select's list): where an arrow goes, and which item typing finds. No DOM. */

/**
 * The index a key moves to, in a list of `count` items with `current` focused (-1: none yet). -1 when the key is not
 * a move, or there is nothing to move to. At either end an arrow goes round with `loop`, and stays put without.
 */
export function stepTo(key: string, current: number, count: number, loop: boolean): number {
  if (count === 0) return -1
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  if (key === 'ArrowDown') {
    if (current < 0) return 0
    if (current + 1 < count) return current + 1
    return loop ? 0 : current
  }
  if (key === 'ArrowUp') {
    if (current < 0) return count - 1
    if (current > 0) return current - 1
    return loop ? count - 1 : current
  }
  return -1
}

/** The words typed so far: letters typed within `timeout` ms of each other make one query. */
export class Typeahead {
  #query = ''
  #at = Number.NEGATIVE_INFINITY
  readonly #timeout: number

  constructor(timeout = 500) {
    this.#timeout = timeout
  }

  /** Adds a typed character at time `now` (ms) and returns the query. */
  push(character: string, now: number): string {
    this.#query = now - this.#at > this.#timeout ? character : this.#query + character
    this.#at = now
    return this.#query
  }

  reset(): void {
    this.#query = ''
    this.#at = Number.NEGATIVE_INFINITY
  }
}

/**
 * The item a query finds, or -1. One letter (or one letter again and again) goes to the next item that starts with it,
 * after `current` and round; more letters keep the current item while it still starts with them, else find the first.
 */
export function matchLabel(labels: readonly string[], current: number, query: string): number {
  const needle = query.toLowerCase()
  const first = needle.charAt(0)
  const repeated = needle.length > 1 && needle.split('').every((character) => character === first)
  const word = repeated ? first : needle
  const start = Math.max(0, repeated || needle.length === 1 ? current + 1 : current)
  for (let step = 0; step < labels.length; step += 1) {
    const index = (start + step) % labels.length
    if (labels[index]?.toLowerCase().startsWith(word) === true) return index
  }
  return -1
}
