import { createGlass, type BackdropSource, type GlassOptions } from '@skylence-ai/liquidglass'
import { useCallback, useEffect, type Ref, type RefCallback, type RefObject } from 'react'

/** A picture to draw the glass from: an image, canvas or ImageData, or a ref to it. */
export type SourceBackdrop = RefObject<BackdropSource | null> | BackdropSource | null | undefined

/** What `useGlass` takes: `createGlass`'s options, with the backdrop also as a ref. */
export type UseGlassOptions = { [K in Exclude<keyof GlassOptions, 'backdrop'>]?: GlassOptions[K] | undefined } & {
  /**
   * The image, canvas or ImageData under the glass, or a ref to it. Where WebGL2 is available the
   * glass then draws itself from it (the webgl2 tier). A ref is read when the glass mounts. A string is
   * a CSS selector, as Liquid Glass UI's `backdrop` is: the glass refracts what the DOM holds behind it,
   * in the closest ancestor that matches (`createGlass` says how and what it costs).
   */
  backdrop?: SourceBackdrop | string
}

/** What a button and a plain glass take of them: the rest is other components' glass. */
export type PlainGlassOptions = Pick<
  UseGlassOptions,
  'refraction' | 'bevel' | 'tint' | 'material' | 'backdrop' | 'live' | 'interactive' | 'pull' | 'tier'
>

export function sourceOf(backdrop: SourceBackdrop): BackdropSource | undefined {
  if (backdrop === null || backdrop === undefined) return undefined
  return 'current' in backdrop ? (backdrop.current ?? undefined) : backdrop
}

/** A JSON.stringify replacer that writes every object's keys in order, so the same optics written in another key order read the same. */
export function sortKeys(_key: string, value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/** The options that were given: a prop left out is `undefined`. */
function given(options: Omit<UseGlassOptions, 'backdrop'>): Omit<GlassOptions, 'backdrop'> {
  // Only what is undefined is taken out.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as GlassOptions
}

/**
 * Puts glass on the element in `ref` once it has mounted (`createGlass`), and takes it off when it
 * unmounts or an option changes. It runs in an effect, after hydration, so the server and the
 * client render the same markup: give the element `data-glass` yourself for the material's first
 * paint. One glass per element: put it on an element no other glass is on.
 */
export function useGlass(ref: RefObject<HTMLElement | null>, options: UseGlassOptions = {}): void {
  const { backdrop, ...plain } = options
  // What they say, not which object they are: optics written in place are a new one on every render, and the glass is
  // made again only when they change.
  const said = JSON.stringify(plain, sortKeys)
  useEffect(() => {
    const node = ref.current
    // Read here, not while rendering: a ref to a sibling is only set once React has committed.
    const source = typeof backdrop === 'string' ? backdrop : sourceOf(backdrop)
    const glass =
      node === null
        ? null
        : createGlass(node, { ...given(plain), ...(source === undefined ? {} : { backdrop: source }) })
    return () => {
      glass?.destroy()
    }
  }, [ref, backdrop, said])
}

/** A ref that sets the component's own ref object and the one its caller passed. */
export function useRefs<T>(own: RefObject<T | null>, theirs: Ref<T> | undefined): RefCallback<T> {
  return useCallback(
    (node: T | null) => {
      own.current = node
      if (typeof theirs === 'function') theirs(node)
      else if (theirs !== null && theirs !== undefined) theirs.current = node
    },
    [own, theirs],
  )
}
