import { afterRenderEffect, ElementRef, inject } from '@angular/core'
import { createGlass, type BackdropSource, type GlassOptions } from '@skylence-ai/liquidglass'

/** A backdrop as an Angular template holds one: the element itself (a template reference variable) or an `ElementRef` to it. */
export type GlassBackdrop = BackdropSource | ElementRef<BackdropSource> | null | undefined

/** `createGlass`'s options, with the backdrop also as an `ElementRef`. */
export type GlassInputs = { [K in Exclude<keyof GlassOptions, 'backdrop'>]?: GlassOptions[K] | undefined } & {
  /**
   * The image or canvas under the glass, or an `ElementRef` to it. Where WebGL2 is available the
   * glass then draws itself from it (the webgl2 tier). It is read after the glass's element renders.
   */
  backdrop?: GlassBackdrop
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

function sourceOf(backdrop: GlassBackdrop): BackdropSource | undefined {
  if (backdrop === null || backdrop === undefined) return undefined
  return backdrop instanceof ElementRef ? backdrop.nativeElement : backdrop
}

/**
 * Puts glass on the host element once it has rendered in the browser (`createGlass`), and takes it
 * off when the host is destroyed or an option changes. It runs after rendering and never on the
 * server, so the server and the client render the same markup. Call it in a constructor (an
 * injection context), with a function that reads the options from inputs.
 */
export function glassOnHost(options: () => GlassInputs): void {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  afterRenderEffect((onCleanup) => {
    const { refraction, bevel, tint, material, backdrop, live, interactive, pull, tier } = options()
    // Read here, not while rendering: a template reference to a sibling is only there once it has rendered.
    const source = sourceOf(backdrop)
    const glass = createGlass(element, {
      ...(refraction === undefined ? {} : { refraction }),
      ...(bevel === undefined ? {} : { bevel }),
      ...(tint === undefined ? {} : { tint }),
      ...(material === undefined ? {} : { material }),
      ...(source === undefined ? {} : { backdrop: source }),
      ...(live === undefined ? {} : { live }),
      ...(interactive === undefined ? {} : { interactive }),
      ...(pull === undefined ? {} : { pull }),
      ...(tier === undefined ? {} : { tier }),
    })
    onCleanup(() => {
      glass.destroy()
    })
  })
}
