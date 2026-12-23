import { computed, onMounted, shallowRef, watch, type ShallowRef } from 'vue'

import { sortKeys } from './use-glass.ts'

/** `T` with the options that are `undefined` left out, as the glass package takes them. */
export type Given<T> = { [K in keyof T]?: Exclude<T[K], undefined> }

/** The options that were given: a prop left out is `undefined` in Vue. */
export function given<T extends object>(options: T): Given<T> {
  // Only what is undefined is taken out.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as Given<T>
}

/** Whether two sets of options say the same. Optics written in place are a new object on every render, so they are compared by what they say. */
function same(a: object, b: object): boolean {
  const before = new Map<string, unknown>(Object.entries(a))
  const now = Object.entries(b)
  return (
    before.size === now.length &&
    now.every(([key, value]: [string, unknown]) => {
      const was = before.get(key)
      return (
        Object.is(was, value) || (key === 'optics' && JSON.stringify(was, sortKeys) === JSON.stringify(value, sortKeys))
      )
    })
  )
}

/**
 * Makes something of the element in `target` once the component has mounted, again when one of its
 * `options` changes, and takes it off (`destroy`) before that and when the component unmounts.
 * `options` is read after mounting, so a ref to another element is set by then; what `make` itself
 * reads is not followed. Nothing is made while `options` answers null (a popup with no trigger yet).
 */
export function useMade<E extends HTMLElement, O extends object, M extends { destroy: () => void }>(
  target: Readonly<ShallowRef<E | null>>,
  options: () => O | null,
  make: (node: E, options: Given<O>) => M,
): Readonly<ShallowRef<M | null>> {
  const made: ShallowRef<M | null> = shallowRef(null)
  onMounted(() => {
    const wanted = computed<Given<O> | null>((old) => {
      const now = options()
      if (now === null) return null
      const next = given(now)
      return old !== undefined && old !== null && same(old, next) ? old : next
    })
    watch(
      [target, wanted] as const,
      ([node, now], _old, onCleanup) => {
        if (node === null || now === null) return
        const it = make(node, now)
        made.value = it
        onCleanup(() => {
          made.value = null
          it.destroy()
        })
      },
      { immediate: true, flush: 'post' },
    )
  })
  return made
}
