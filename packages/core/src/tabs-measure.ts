/*!
 * Ported from Liquid Glass UI's GlassLens (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-lens.tsx, measure and the colour rules). MIT License, Copyright (c) 2026 Bilal Abdullah
 * Gürşen; full notice in glass-shader.ts.
 */

/** What the lens of tabs reads of the page's styles: the selected tab's box and colours, and the colours a label has under the clear lens. */

import type { Rgb } from './look.ts'
import { lerp } from './motion.ts'
import { resolveRgba, StyleCache } from './styles.ts'
import type { Box } from './tabs-lens.ts'

const luminance = (c: readonly number[]): number => {
  const [r = 0, g = 0, b = 0] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** The corner radius of `el` in px (`20px`, `50%`) on a w × h box. */
function cornerOf(el: Element, w: number, h: number): number {
  const v = getComputedStyle(el).borderTopLeftRadius
  return v.endsWith('%') ? (Math.min(w, h) * Number(v.slice(0, -1))) / 100 : Number(v.replace(/px$/u, '')) || 0
}

export class Measure {
  readonly #doc: Document
  readonly #styles: StyleCache

  constructor(root: HTMLElement, win: Window) {
    this.#doc = root.ownerDocument
    this.#styles = new StyleCache(root, null, win)
  }

  /** The tab list's own class or style changed. */
  glassChanged(): void {
    this.#styles.glassChanged()
  }

  /** The page's theme changed. */
  pageChanged(): void {
    this.#styles.pageChanged()
  }

  /** The lens's colour (the selected tab's fill), the colour the tabs sit on, and the track as the clear lens shows it. */
  color: Rgb = [1, 1, 1]
  surface: Rgb = [1, 1, 1]
  track: Rgb = [1, 1, 1]
  /** The selected label's colour: kept while the lens is out, as the tab it sits on changes. */
  selected = 'white'

  /**
   * The selected tab's box in `root`, and its colours read (the colour of its label unless `keep`).
   * Null where no tab is selected or it has no size.
   */
  read(root: HTMLElement, keep: boolean): Box | null {
    const tab = root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
    if (tab === null) return null
    const a = root.getBoundingClientRect()
    const b = tab.getBoundingClientRect()
    if (b.width < 2 || b.height < 2) return null
    const doc = root.ownerDocument
    const style = getComputedStyle(tab)
    const fill = resolveRgba(style.backgroundColor, doc)
    // (A fill that is hidden while the lens is out leaves the lens its colour.)
    if (fill[3] > 0) this.color = [fill[0], fill[1], fill[2]]
    this.surface = this.#styles.surface()
    const t = resolveRgba(getComputedStyle(root).backgroundColor, doc)
    this.track = [
      lerp(this.surface[0], t[0], t[3]),
      lerp(this.surface[1], t[1], t[3]),
      lerp(this.surface[2], t[2], t[3]),
    ]
    if (!keep) this.selected = style.color
    const r = cornerOf(tab, b.width, b.height)
    return {
      x: b.left - a.left + b.width / 2,
      y: b.top - a.top + b.height / 2,
      w: b.width,
      h: b.height,
      r: r >= Math.min(b.width, b.height) / 2 - 0.5 ? null : r,
    }
  }

  /** How well a colour reads on the track: its contrast with it, 1 to 21. */
  #reads(css: string): number {
    const c = resolveRgba(css, this.#doc)
    const on = luminance([0, 1, 2].map((i) => lerp(this.track[i] ?? 0, c[i] ?? 0, c[3])))
    const track = luminance(this.track)
    return (Math.max(on, track) + 0.05) / (Math.min(on, track) + 0.05)
  }

  /**
   * Beneath the clear lens a label takes the selected colour too, so the colour changes at the
   * lens's edge. Not where the label would be lost on the track: there it keeps its own.
   */
  readonly through = (own: string): string => (this.#reads(this.selected) >= this.#reads(own) ? this.selected : own)
}
