import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'

import { sortKeys } from './glass.js'

/** `T` with the options that are `undefined` left out, as the glass package takes them. */
export type Given<T> = { [K in keyof T]?: Exclude<T[K], undefined> }

/** The options that were given: a prop left out is `undefined`. */
export function given<T extends object>(options: T): Given<T> {
  // Only what is undefined is taken out.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as Given<T>
}

/** Whether a value is written in place, so that it is told by what it says and not by which object it is: optics, a number format. */
const isPlain = (value: unknown): value is object =>
  Array.isArray(value) ||
  (typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype)

function same(a: object, b: object): boolean {
  const before = new Map<string, unknown>(Object.entries(a))
  const now = Object.entries(b)
  return (
    before.size === now.length &&
    now.every(([key, value]: [string, unknown]) => {
      const was = before.get(key)
      return (
        Object.is(was, value) ||
        (isPlain(was) && isPlain(value) && JSON.stringify(was, sortKeys) === JSON.stringify(value, sortKeys))
      )
    })
  )
}

/** The options given, as one object that stays the same for as long as they say the same. Call it while a component is set up. */
export function stable<O extends object>(options: () => O): () => Given<O> {
  let last: Given<O> | undefined
  const now = $derived.by(() => {
    const next = given(options())
    if (last === undefined || !same(last, next)) last = next
    return last
  })
  return () => now
}

/**
 * Makes something of an element once it has mounted, and takes it off (`destroy`) when it unmounts or
 * the attachment is made again: `{@attach made(options(), createSwitch)}`, with `options` from
 * `stable`. Like `glass` it is made after Svelte's pending flush, so a `bind:this` backdrop that lands
 * in the same flush is there, and what `make` reads is not followed. `hold` is given what was made,
 * and null as it goes.
 */
export function made<O extends object, M extends { destroy(): void }, E extends HTMLElement = HTMLElement>(
  options: O,
  make: (node: E, options: O) => M,
  hold?: (made: M | null) => void,
): Attachment<E> {
  return (node) => {
    let it: M | undefined
    let live = true
    void tick()
      .then(() => {
        if (!live) return
        it = make(node, options)
        hold?.(it)
      })
      .catch(reportError)
    return () => {
      live = false
      if (it === undefined) return
      hold?.(null)
      it.destroy()
    }
  }
}
