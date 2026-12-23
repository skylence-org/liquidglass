import { afterRenderEffect, computed, ElementRef, inject } from '@angular/core'
import { createGlass, type BackdropSource, type GlassOptics, type GlassOptions } from '@skylence-ai/liquidglass'

/** A backdrop as an Angular template holds one: the element itself (a template reference variable) or an `ElementRef` to it. */
export type GlassBackdrop = BackdropSource | ElementRef<BackdropSource> | null | undefined

/** The options of `createGlass` that a component or directive here passes on, with the backdrop also as an `ElementRef`. */
export type GlassInputs = {
  [K in Exclude<keyof GlassOptions, 'backdrop' | 'shadow' | 'droplet'>]?: GlassOptions[K] | undefined
} & {
  /**
   * The image or canvas under the glass, or an `ElementRef` to it. Where WebGL2 is available the
   * glass then draws itself from it (the webgl2 tier). It is read after the glass's element renders.
   * A string is a CSS selector, as Liquid Glass UI's `backdrop` is: the glass refracts what the DOM
   * holds behind it, in the closest ancestor that matches (`createGlass` says how and what it costs).
   */
  backdrop?: GlassBackdrop | string
}

/** A boolean input that also takes an attribute (`live`, `live="false"`), and leaves `undefined` to the default. */
export function optionalBoolean(value: boolean | string | null | undefined): boolean | undefined {
  if (value === undefined || value === null) return undefined
  return value === true || value === '' || (typeof value === 'string' && value !== 'false')
}

/** A number input that also takes an attribute (`tint="0"`), and leaves `undefined` to the default. */
export function optionalNumber(value: number | string | null | undefined): number | undefined {
  if (value === undefined || value === null || value === '') return undefined
  return Number(value)
}

/** A number input as `optionalNumber`, for one whose default is said here: `undefined` is that default. */
export function numberOr(standard: number): (value: number | string | null | undefined) => number {
  return (value) => optionalNumber(value) ?? standard
}

/** What the glass package takes of a `backdrop`: what an `ElementRef` holds, else the backdrop as it is. */
export function sourceOf(backdrop: GlassBackdrop): BackdropSource | undefined {
  if (backdrop === null || backdrop === undefined) return undefined
  return backdrop instanceof ElementRef ? backdrop.nativeElement : backdrop
}

/** A JSON.stringify replacer that writes every object's keys in order, so the same optics written in another key order read the same. */
export function sortKeys(_key: string, value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/**
 * Puts glass on the host element once it has rendered in the browser (`createGlass`), and takes it
 * off when the host is destroyed or an option changes. It runs after rendering and never on the
 * server, so the server and the client render the same markup. Call it in a constructor (an
 * injection context), with a function that reads the options from inputs.
 */
export function glassOnHost(options: () => GlassInputs): void {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  glassOn(() => element, options)
}

/** `glassOnHost` for an element of the component's own. */
export function glassOn(target: () => HTMLElement, options: () => GlassInputs): void {
  // Optics written in place are a new object whenever their input is set again: the glass is made again only when they change.
  // `options` gives them as a getter, so only this reads them.
  const optics = computed(() => {
    const given = options().optics
    return given === undefined ? undefined : JSON.stringify(given, sortKeys)
  })
  afterRenderEffect((onCleanup) => {
    const { refraction, bevel, tint, material, backdrop, live, interactive, pull, tier, kind, blur, restHeight } =
      options()
    const shown = optics()
    // Read here, not while rendering: a template reference to a sibling is only there once it has rendered.
    const source = typeof backdrop === 'string' ? backdrop : sourceOf(backdrop)
    const glass = createGlass(target(), {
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
      // The optics given, read back from what the effect hangs on.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      ...(shown === undefined ? {} : { optics: JSON.parse(shown) as GlassOptics }),
    })
    onCleanup(() => {
      glass.destroy()
    })
  })
}
