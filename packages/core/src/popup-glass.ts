/** The glass of a popup: made when it opens, of the card glass every surface over the page has, and gone with it. */

import { PANE_BLUR, PANE_TINT, paneOptics } from './dialog-look.ts'
import { createGlass, type Glass } from './glass.ts'
import { hostOn } from './guest.ts'
import { Growth } from './popup-growth.ts'
import type { Opening } from './popup-motion.ts'
import { pictureOf } from './popup-picture.ts'
import type { PopupGlassOptions } from './popup.ts'
import { tempoOf } from './tempo.ts'

export type PopupGlass = {
  glass: Glass
  /** What it was made with: a submenu's is the same. */
  look: PopupGlassOptions
  /** The motion of a popup whose glass goes on from its button's. */
  growth: Growth | null
}

/** Makes the glass of `element`. `out`: the element whose glass it goes on from, where that is drawn, and how it comes out of it; null for a popup that opens by CSS alone. */
export function popupGlass(
  element: HTMLElement,
  own: PopupGlassOptions,
  out: { button: HTMLElement; opening: Opening } | null,
): PopupGlass {
  const from = out === null ? null : pictureOf(out.button)
  const { optics, ...picture } = from ?? {}
  const look = { ...picture, ...own, optics: { ...optics, ...own.optics } }
  const { tint = PANE_TINT, blur = PANE_BLUR, backdrop, live, tier } = look
  const glass = createGlass(element, {
    kind: 'card',
    tint,
    blur,
    optics: paneOptics(look.optics),
    ...(backdrop === undefined ? {} : { backdrop }),
    ...(live === undefined ? {} : { live }),
    ...(tier === undefined ? {} : { tier }),
  })
  const win = element.ownerDocument.defaultView
  // (A popup kept to a lower tier has no glass to go on with.)
  if (out === null || from === null || win === null || hostOn(element) === undefined)
    return { glass, look, growth: null }
  const tempo = (): ReturnType<typeof tempoOf> => {
    const mark = element.dataset['glassTempo']
    return tempoOf(mark === 'quick' || mark === 'default' ? mark : undefined)
  }
  return { glass, look, growth: new Growth(out.button, element, win, out.opening(out.button, element), tempo) }
}
