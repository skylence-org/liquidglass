import { createGlass, type BackdropSource, type GlassOptics, type GlassOptions } from '@skylence-ai/liquidglass'
import { tick } from 'svelte'
import type { Action } from 'svelte/action'
import type { Attachment } from 'svelte/attachments'

/** A picture to draw the glass from: an image, canvas or ImageData, such as the value of a `bind:this`, also as `null` while it is not set. */
export type SourceBackdrop = BackdropSource | null | undefined

/** What `glass` takes: `createGlass`'s options, with the backdrop also as `null`, for a `bind:this` not yet set. */
export type GlassAttachmentOptions = {
  [K in Exclude<keyof GlassOptions, 'backdrop'>]?: GlassOptions[K] | undefined
} & {
  /**
   * The image, canvas or ImageData under the glass. Where WebGL2 is available the glass then draws itself
   * from it (the webgl2 tier). Pass the variable of a `bind:this`: the glass is made again when it is set.
   * A string is a CSS selector, as Liquid Glass UI's `backdrop` is: the glass refracts what the DOM holds
   * behind it, in the closest ancestor that matches (`createGlass` says how and what it costs).
   */
  backdrop?: SourceBackdrop | string
}

/** `createGlass`'s options from these, leaving out what is not given. */
function optionsOf(options: GlassAttachmentOptions): GlassOptions {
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
  } = options
  return {
    ...(refraction === undefined ? {} : { refraction }),
    ...(bevel === undefined ? {} : { bevel }),
    ...(tint === undefined ? {} : { tint }),
    ...(material === undefined ? {} : { material }),
    ...(backdrop === undefined || backdrop === null ? {} : { backdrop }),
    ...(live === undefined ? {} : { live }),
    ...(interactive === undefined ? {} : { interactive }),
    ...(pull === undefined ? {} : { pull }),
    ...(tier === undefined ? {} : { tier }),
    ...(kind === undefined ? {} : { kind }),
    ...(blur === undefined ? {} : { blur }),
    ...(optics === undefined ? {} : { optics }),
    ...(restHeight === undefined ? {} : { restHeight }),
    ...(shadow === undefined ? {} : { shadow }),
    ...(droplet === undefined ? {} : { droplet }),
  }
}

/** A JSON.stringify replacer that writes every object's keys in order, so the same optics written in another key order read the same. */
export function sortKeys(_key: string, value: unknown): unknown {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/**
 * Optics as a string that is the same for the same optics written in another key order: what a
 * component's glass hangs on, so optics written in place (a new object on every render) do not make
 * it again. `opticsOfKey` reads them back.
 */
export function opticsKey(optics: GlassOptics | undefined): string | undefined {
  return optics === undefined ? undefined : JSON.stringify(optics, sortKeys)
}

/** The optics `opticsKey` wrote. */
export function opticsOfKey(key: string | undefined): GlassOptics | undefined {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return key === undefined ? undefined : (JSON.parse(key) as GlassOptics)
}

/**
 * Puts glass on an element once it has mounted (`createGlass`), and takes it off when it unmounts or
 * an option changes: `<div {@attach glass({ backdrop })}>`. The glass is made after Svelte's pending
 * flush, so a `bind:this` backdrop that lands in the same flush is read first and the glass is made
 * once, on its final tier. A throw while making it is reported like any uncaught error
 * (`reportError`: the page's `error` event), not left as a rejected promise. An attachment runs in
 * the browser only, so the server and the client render the same markup: give the element
 * `data-glass` yourself for the material's first paint. One glass per element: put it on an element
 * no other glass is on.
 */
export function glass(options: GlassAttachmentOptions = {}): Attachment<HTMLElement> {
  return (node) => {
    let made: ReturnType<typeof createGlass> | undefined
    let live = true
    void tick()
      .then(() => {
        if (live) made = createGlass(node, optionsOf(options))
      })
      .catch(reportError)
    return () => {
      live = false
      made?.destroy()
    }
  }
}

/**
 * `glass` as an action: `<div use:glassAction={{ backdrop }}>`. Changed options make the glass again.
 * Like the attachment it makes the glass after Svelte's pending flush, so a `bind:this` backdrop
 * that lands in the same flush is read first, and a glass the element loses before then is never made.
 */
export const glassAction: Action<HTMLElement, GlassAttachmentOptions | undefined> = (node, options) => {
  let made: ReturnType<typeof createGlass> | undefined
  // Counts the requests: a glass made after the flush is the latest one's, or nobody's once destroyed.
  let latest = 0
  const make = (given: GlassAttachmentOptions | undefined): void => {
    latest += 1
    const mine = latest
    made?.destroy()
    made = undefined
    void tick()
      .then(() => {
        if (latest === mine) made = createGlass(node, optionsOf(given ?? {}))
      })
      .catch(reportError)
  }
  make(options)
  return {
    update: make,
    destroy() {
      latest += 1
      made?.destroy()
      made = undefined
    },
  }
}

/** A style with these custom properties after it, as one string: undefined when nothing is in it, so no empty attribute is rendered. */
export function withLook(
  style: string | null | undefined,
  look: Record<`--${string}`, string | undefined>,
): string | undefined {
  const added = Object.entries(look).flatMap(([name, value]) => (value === undefined ? [] : [`${name}:${value}`]))
  if (added.length === 0) return style ?? undefined
  return [
    ...(style === null || style === undefined || style === '' ? [] : [style.replace(/;\s*$/u, '')]),
    ...added,
  ].join(';')
}

/**
 * The inline style, kept apart from what the glass writes on the element (its `--glass-refraction`,
 * `translate` and `scale`). A `style` attribute that Svelte updates replaces the whole attribute,
 * glass's properties with it; this sets and removes the declarations of the string one by one. The
 * component renders the first value as the attribute, so the server markup has it too.
 */
export function inlineStyle(value: string | null | undefined): Attachment<HTMLElement> {
  return (node) => {
    const parsed = node.ownerDocument.createElement('div').style
    parsed.cssText = value ?? ''
    const names = [...parsed]
    for (const name of names)
      node.style.setProperty(name, parsed.getPropertyValue(name), parsed.getPropertyPriority(name))
    return () => {
      for (const name of names) node.style.removeProperty(name)
    }
  }
}
