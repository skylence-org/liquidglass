import { createGlass, type BackdropSource, type GlassOptics, type GlassOptions } from '@skylence-ai/liquidglass'
import { createEffect, createMemo, onCleanup, type Accessor } from 'solid-js'

/** What `useGlass` takes: `createGlass`'s options, with the backdrop also as an accessor. */
export type UseGlassOptions = { [K in Exclude<keyof GlassOptions, 'backdrop'>]?: GlassOptions[K] | undefined } & {
  /**
   * The image or canvas under the glass, or a function that returns it (a signal, or `() => image`
   * for an element given `ref={image}`). Where WebGL2 is available the glass then draws itself from
   * it (the webgl2 tier). It is read after the glass mounts.
   */
  backdrop?: Accessor<BackdropSource | null | undefined> | BackdropSource | null | undefined
}

/** The option names `useGlass` takes of a button or a plain glass: what a component splits off its props. */
export const glassKeys = [
  'refraction',
  'bevel',
  'tint',
  'material',
  'backdrop',
  'live',
  'interactive',
  'pull',
  'tier',
] as const

/** A JSON.stringify replacer that writes every object's keys in order, so the same optics written in another key order read the same. */
function sortKeys(_key: string, value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

function sourceOf(backdrop: UseGlassOptions['backdrop']): BackdropSource | undefined {
  const source = typeof backdrop === 'function' ? backdrop() : backdrop
  return source ?? undefined
}

/**
 * Puts glass on the element `element()` returns once it has mounted (`createGlass`), and takes it
 * off when it unmounts or an option changes. It runs in an effect, which Solid never runs while
 * rendering on the server, so the server and the client render the same markup: give the element
 * `data-glass` yourself for the material's first paint. One glass per element: put it on an
 * element no other glass is on.
 *
 * `options` is read inside the effect, so give it as a function (or an object of getters, as a
 * component's props are) and a change in a signal it reads makes the glass again.
 */
export function useGlass(
  element: Accessor<HTMLElement | null | undefined>,
  options: Accessor<UseGlassOptions> | UseGlassOptions = {},
): void {
  // Optics written in place are a new object on every read of a changed prop: the glass is made again only when they change.
  const optics = createMemo(() => {
    const given = (typeof options === 'function' ? options() : options).optics
    return given === undefined ? undefined : JSON.stringify(given, sortKeys)
  })
  createEffect(() => {
    const { refraction, bevel, tint, material, backdrop, live, interactive, pull, tier, kind, blur } =
      typeof options === 'function' ? options() : options
    const shown = optics()
    const node = element()
    // Read here, not while rendering: a ref to a sibling is only set once Solid has mounted it.
    const source = sourceOf(backdrop)
    if (node === null || node === undefined) return
    const glass = createGlass(node, {
      ...(refraction === undefined ? {} : { refraction }),
      ...(bevel === undefined ? {} : { bevel }),
      ...(tint === undefined ? {} : { tint }),
      ...(material === undefined ? {} : { material }),
      ...(source === undefined ? {} : { backdrop: source }),
      ...(live === undefined ? {} : { live }),
      ...(interactive === undefined ? {} : { interactive }),
      ...(pull === undefined ? {} : { pull }),
      ...(tier === undefined ? {} : { tier }),
      ...(kind === undefined ? {} : { kind }),
      ...(blur === undefined ? {} : { blur }),
      // The optics given, read back from what the effect hangs on.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      ...(shown === undefined ? {} : { optics: JSON.parse(shown) as GlassOptics }),
    })
    onCleanup(() => {
      glass.destroy()
    })
  })
}
