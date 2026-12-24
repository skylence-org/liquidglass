/**
 * The picture a popup's glass draws from when it is given none: its button's. The two are one body of glass, so they show
 * the same page: the same canvas, image or selector, uploaded already, from the first frame. Past the edge of that picture
 * the glass shows the colour of the page it sits on. A button in a colour of its own (tinted glass) has no picture: the
 * popup is glass of that colour over the page's, as Liquid Glass UI has it for a control painted in its own fill.
 */

import type { GlassOptics } from './card.ts'
import { optionsOn } from './glass.ts'
import { hostOn } from './guest.ts'
import type { Rgb } from './look.ts'
import type { PopupGlassOptions } from './popup.ts'

/** Under a painted button the popup's colour covers this much of the page (their FILLED). */
const FILLED = 0.92

const css = (c: Rgb): string => `rgb(${c.map((v) => v * 255).join(' ')})`

/** What to make a popup's glass with, so that it goes on from the glass on `source`. Null: that glass is not drawn. */
export function pictureOf(
  source: HTMLElement,
): Pick<PopupGlassOptions, 'backdrop' | 'live' | 'tint' | 'optics'> | null {
  if (source.dataset['glassTier'] !== 'webgl2') return null
  const { backdrop, live } = optionsOn(source) ?? {}
  const look = hostOn(source)?.seen()?.look
  if (look === undefined) return null
  if (look.tinted === undefined)
    return backdrop === undefined ? null : { backdrop, ...(live === undefined ? {} : { live }) }
  const [r, g, b] = look.surface
  const page = new ImageData(new Uint8ClampedArray([r * 255, g * 255, b * 255, 255]), 1, 1)
  const optics: GlassOptics = { tintColor: css(look.tinted.color) }
  return { backdrop: page, tint: FILLED, optics }
}
