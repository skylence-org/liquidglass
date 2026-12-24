import { createGlass, type BackdropSource, type GlassOptics, type GlassOptions } from '@skylence-ai/liquidglass'
import { computed, isRef, onMounted, toValue, watchEffect, type MaybeRefOrGetter, type Ref } from 'vue'

/** A picture to draw the glass from: an image, canvas or ImageData, or a ref to it. */
export type SourceBackdrop = Readonly<Ref<BackdropSource | null | undefined>> | BackdropSource | null | undefined

/** What `useGlass` takes: `createGlass`'s options, with the backdrop also as a ref. */
export type UseGlassOptions = { [K in Exclude<keyof GlassOptions, 'backdrop'>]?: GlassOptions[K] | undefined } & {
  /**
   * The image, canvas or ImageData under the glass, or a ref to it. Where WebGL2 is available the glass then
   * draws itself from it (the webgl2 tier). A ref is read once the glass has mounted, and the glass
   * is made again if the ref later points at another element. A string is a CSS selector, as Liquid Glass
   * UI's `backdrop` is: the glass refracts what the DOM holds behind it, in the closest ancestor that
   * matches (`createGlass` says how and what it costs).
   */
  backdrop?: SourceBackdrop | string
}

export function sourceOf(backdrop: SourceBackdrop): BackdropSource | undefined {
  if (backdrop === null || backdrop === undefined) return undefined
  return isRef(backdrop) ? (backdrop.value ?? undefined) : backdrop
}

/** What `createGlass` takes of a `backdrop`: a selector as it is, else the picture (a ref's, once it is set). */
export function pictureOf(backdrop: UseGlassOptions['backdrop']): BackdropSource | string | undefined {
  return typeof backdrop === 'string' ? backdrop : sourceOf(backdrop)
}

/** A JSON.stringify replacer that writes every object's keys in order, so the same optics written in another key order read the same. */
export function sortKeys(_key: string, value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/**
 * Puts glass on `target` (a template ref, an element or a getter) once the component has mounted
 * (`createGlass`), and takes it off when the component unmounts or an option changes. `options` is
 * an object (plain, reactive or a ref) or a getter, read after mounting, never while rendering: the
 * server and the client render the same markup, so give the element `data-glass` yourself for the
 * material's first paint. One glass per element: put it on an element no other glass is on.
 */
export function useGlass(
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  options: MaybeRefOrGetter<UseGlassOptions> = {},
): void {
  // Optics written in place are a new object on every render: the glass is made again only when they change.
  const optics = computed(() => {
    const given = toValue(options).optics
    return given === undefined ? undefined : JSON.stringify(given, sortKeys)
  })
  onMounted(() => {
    // Runs after the DOM is patched, so a render that changes an option has finished with the element
    // before the glass is made again.
    watchEffect(
      (onCleanup) => {
        const node = toValue(target)
        const {
          refraction,
          bevel,
          tint,
          material,
          backdrop,
          live,
          interactive,
          pull,
          tier,
          kind,
          blur,
          restHeight,
          shadow,
          droplet,
        } = toValue(options)
        const shown = optics.value
        const source = pictureOf(backdrop)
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
          ...(restHeight === undefined ? {} : { restHeight }),
          // (A copy: a reactive one's fields are read here, so a change to one makes the glass again.)
          ...(shadow === undefined ? {} : { shadow: { ...shadow } }),
          ...(droplet === undefined ? {} : { droplet }),
          // The optics given, read back from what the effect hangs on.
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion
          ...(shown === undefined ? {} : { optics: JSON.parse(shown) as GlassOptics }),
        })
        onCleanup(() => {
          glass.destroy()
        })
      },
      { flush: 'post' },
    )
  })
}
