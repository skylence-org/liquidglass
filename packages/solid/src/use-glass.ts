import { createGlass, type BackdropSource, type GlassOptions } from '@skylence-ai/liquidglass'
import type { Accessor } from 'solid-js'

import { useMade } from './made.ts'

/** A picture to draw the glass from: an image, canvas or ImageData, or a function that returns it (a signal, or `() => image`). */
export type SourceBackdrop = Accessor<BackdropSource | null | undefined> | BackdropSource | null | undefined

/** What `useGlass` takes: `createGlass`'s options, with the backdrop also as an accessor. */
export type UseGlassOptions = { [K in Exclude<keyof GlassOptions, 'backdrop'>]?: GlassOptions[K] | undefined } & {
  /**
   * The image, canvas or ImageData under the glass, or a function that returns it (a signal, or
   * `() => image` for an element given `ref={image}`). Where WebGL2 is available the glass then draws
   * itself from it (the webgl2 tier). It is read after the glass mounts. A string is a CSS selector, as
   * Liquid Glass UI's `backdrop` is: the glass refracts what the DOM holds behind it, in the closest
   * ancestor that matches (`createGlass` says how and what it costs).
   */
  backdrop?: SourceBackdrop | string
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

/** What a button and a plain glass take of the options: the rest is other components' glass. */
export type PlainGlassOptions = Pick<UseGlassOptions, (typeof glassKeys)[number]>

/** What the glass package takes of a `backdrop`: a function's answer, else the backdrop as it is. */
export function sourceOf<T>(backdrop: Accessor<T> | T): Exclude<T, null> | undefined {
  // A backdrop is never a function itself.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const source = typeof backdrop === 'function' ? (backdrop as Accessor<T>)() : backdrop
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return (source ?? undefined) as Exclude<T, null> | undefined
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
  useMade(
    element,
    () => {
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
        optics,
        restHeight,
        shadow,
        droplet,
      } = typeof options === 'function' ? options() : options
      return {
        refraction,
        bevel,
        tint,
        material,
        backdrop: sourceOf<BackdropSource | string | null | undefined>(backdrop),
        live,
        interactive,
        pull,
        tier,
        kind,
        blur,
        optics,
        restHeight,
        shadow,
        droplet,
      }
    },
    createGlass,
  )
}
