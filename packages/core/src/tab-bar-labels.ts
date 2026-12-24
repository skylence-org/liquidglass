/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/** The labels and icons of a tab bar in the chosen tab's colour, which its lens magnifies: painted by the tabs themselves, once for each press. */

import type { Region } from './render-job.ts'
import type { Box } from './mapping.ts'
import { paintTabs } from './tabs-paint.ts'

const WHOLE = { x: 0, y: 0, width: 1, height: 1 }

export class Labels {
  readonly canvas: HTMLCanvasElement
  /** Takes the second picture the painter makes, for the lens of tabs: nothing reads it. */
  readonly #none: HTMLCanvasElement
  /** They are painted again before they are next shown. */
  stale = true

  constructor(doc: Document) {
    this.canvas = doc.createElement('canvas')
    this.#none = doc.createElement('canvas')
    this.release()
  }

  /** The whole picture, for a lens's canvas this big. */
  static region({ width, height }: Box): Region {
    return { window: WHOLE, visible: WHOLE, width, height }
  }

  /**
   * Paints the tabs of `root` in `colour`, for a lens's canvas that lies at `box` from the bar's corner. They are read
   * as they are laid out, not as the bar is stretched on this frame. `redraw` is called once an icon has loaded.
   */
  paint(root: HTMLElement, box: Box, dpr: number, colour: string, redraw: () => void): void {
    this.stale = false
    this.canvas.width = Math.round(box.width * dpr)
    this.canvas.height = Math.round(box.height * dpr)
    this.#none.width = this.#none.height = 1
    const front = this.canvas.getContext('2d')
    const none = this.#none.getContext('2d')
    if (front === null || none === null) return
    front.setTransform(dpr, 0, 0, dpr, -box.x * dpr, -box.y * dpr)
    const { translate, scale } = root.style
    root.style.translate = root.style.scale = ''
    // (Into `back`, as theirs: an icon may be a box, which the painter leaves out of `front`.)
    paintTabs(front, none, root, { selected: colour, through: () => colour, surface: 'transparent' }, redraw)
    root.style.translate = translate
    root.style.scale = scale
  }

  /** The renderer has its copy: the painted picture is not kept beside it. */
  taken(): void {
    if (this.canvas.width > 0) this.canvas.width = this.canvas.height = 0
  }

  /** The lens is in: they hold nothing until the next press. */
  release(): void {
    this.canvas.width = this.canvas.height = this.#none.width = this.#none.height = 0
    this.stale = true
  }
}
