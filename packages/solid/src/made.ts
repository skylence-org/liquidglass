import { createEffect, createMemo, createSignal, onCleanup, onMount, untrack, type Accessor } from 'solid-js'

/** `T` with the options that are `undefined` left out, as the glass package takes them. */
export type Given<T> = { [K in keyof T]?: Exclude<T[K], undefined> }

/** The options that were given: a prop left out is `undefined`. */
export function given<T extends object>(options: T): Given<T> {
  // Only what is undefined is taken out.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as Given<T>
}

/** A JSON.stringify replacer that writes every object's keys in order, so the same optics written in another key order read the same. */
function sortKeys(_key: string, value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/** Whether a value is written in place, so that it is told by what it says and not by which object it is: optics, a number format. */
const isPlain = (value: unknown): value is object =>
  Array.isArray(value) ||
  (typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype)

/** Whether two sets of options say the same. */
export function same(a: object, b: object): boolean {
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

/**
 * Makes something of the element `target` returns once the component has mounted, again when one of its
 * `options` says something else, and takes it off (`destroy`) before that and when the component unmounts.
 * `options` is read after mounting, never while rendering: a ref to another element is set by then, and the
 * server makes nothing. What `make` itself reads is not followed. Returns what is there now.
 */
export function useMade<E extends HTMLElement, O extends object, M extends { destroy(): void }>(
  target: Accessor<E | null | undefined>,
  options: Accessor<O>,
  make: (node: E, options: Given<O>) => M,
): Accessor<M | undefined> {
  const [made, setMade] = createSignal<M>()
  onMount(() => {
    const wanted = createMemo(() => given(options()), undefined, { equals: same })
    createEffect(() => {
      const node = target()
      const now = wanted()
      if (node === null || node === undefined) return
      const it = untrack(() => make(node, now))
      setMade(() => it)
      onCleanup(() => {
        setMade(undefined)
        it.destroy()
      })
    })
  })
  return made
}
