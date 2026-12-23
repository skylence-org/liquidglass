import { afterRenderEffect, computed, ElementRef, inject, signal, untracked, type Signal } from '@angular/core'

import { sortKeys } from './glass-on-host.ts'

/** `T` with the options that are `undefined` left out, as the glass package takes them. */
export type Given<T> = { [K in keyof T]?: Exclude<T[K], undefined> }

/** The options that were given: an input left out is `undefined`. */
export function given<T extends object>(options: T): Given<T> {
  // Only what is undefined is taken out.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as Given<T>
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

/** What `read` answers the first time, for good: what an attribute starts as, whatever its inputs say later. */
export function once<T>(read: () => T): Signal<T> {
  return computed(() => untracked(read))
}

/** The element the component is put on, as `made` takes it. Call it in an injection context. */
export function hostElement(): () => HTMLElement {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  return () => element
}

/**
 * Makes something of the element `target` returns once it has rendered in the browser, again when one of its
 * `options` says something else, and takes it off (`destroy`) before that and with the component. Nothing is made
 * on the server. What `make` itself reads is not followed. Call it in an injection context; it returns what is
 * there now.
 */
export function made<E extends HTMLElement, O extends object, M extends { destroy(): void }>(
  target: () => E | undefined,
  options: () => O,
  make: (node: E, options: Given<O>) => M,
): Signal<M | null> {
  const current = signal<M | null>(null)
  const wanted = computed(() => given(options()), { equal: same })
  afterRenderEffect((onCleanup) => {
    const node = target()
    const now = wanted()
    if (node === undefined) return
    const it = untracked(() => make(node, now))
    current.set(it)
    onCleanup(() => {
      current.set(null)
      it.destroy()
    })
  })
  return current.asReadonly()
}
