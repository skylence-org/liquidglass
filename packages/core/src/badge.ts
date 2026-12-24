/*!
 * Ported from Liquid Glass UI's GlassBadge (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-badge.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * A badge of glass, after Liquid Glass UI's GlassBadge: a small tinted pill with text flowing
 * through it ("New ▪ New ▪ …"). The text is painted under the glass, so the rim bends the letters
 * as they pass. The badge paints that picture itself (a canvas of its own, in its tint over the
 * colour it sits on, with the text over it: badge-picture.ts) and the glass draws it as its
 * backdrop (`kind: 'badge'`, badge-look.ts): no picture of the page. Three variants: a `label`
 * that flows (still and centred under reduced motion), a `count` (still; over `max` it reads
 * "99+"; hidden at zero on request) and a `dot`. Hovering the badge's positioned parent speeds the
 * flow up. Its colour is `--glass-badge-color`, its text's `color`. Where the glass does not draw
 * (no WebGL2) glass.css paints a CSS badge, the flow a CSS marquee. The text is in the element for
 * assistive technology (`data-glass-badge-text`); `announce` makes it a live region.
 *
 * Left out of theirs: what lies behind the badge (a card's corner) showing through it, softly
 * blurred (they paint a picture of the page there: this has none, and shows the colour the badge
 * sits on), the rim that mirrors the page around it where the tint is clear (`tint` below 0.6), and
 * the light where a press lands on it (the badge lets the pointer through).
 */

import { buildParts, dropParts, renderParts, Written, type Parts } from './badge-dom.ts'
import { badgeHidden, badgeText, variantOf, type GlassBadgeOptions } from './badge-options.ts'
import { paintPicture } from './badge-picture.ts'
import { redrawBackdrop } from './canvas.ts'
import { loopOf, type FrameLoop, type Ticker } from './frames.ts'
import { createGlass, type Glass } from './glass.ts'
import { watchTheme } from './styles.ts'
import type { GlassTier } from './tier.ts'

export type { BadgeVariant, GlassBadgeOptions } from './badge-options.ts'
export { badgeAttributes, badgeHidden, badgeText, countText, variantOf } from './badge-options.ts'

export type GlassBadge = {
  /** The tier drawing this badge right now: webgl2 once the glass has drawn, else css. */
  readonly tier: GlassTier
  /** Shows these options over the ones the badge has (a new count, a new label). */
  update(options: GlassBadgeOptions): void
  /** Takes the badge off: its glass, its picture and what it added to the element go, and the element is left as it was. Safe to call twice. */
  destroy(): void
}

const HOVER_SPEED = 3.5
const HOVER_ACCEL = 1.6

const badges = new WeakMap<HTMLElement, BadgeView>()

/**
 * Makes glass of the element: a badge. It is left to CSS (glass.css, `data-glass-badge`) to size it.
 * There is one badge per element: calling it again returns the badge the element has.
 */
export function createBadge(element: HTMLElement, options: GlassBadgeOptions = {}): GlassBadge {
  const existing = badges.get(element)
  if (existing !== undefined) return existing
  const badge = new BadgeView(element, options)
  badges.set(element, badge)
  return badge
}

class BadgeView implements GlassBadge {
  readonly #element: HTMLElement
  readonly #loop: FrameLoop
  readonly #parts: Parts
  readonly #written: Written
  readonly #offs: (() => void)[] = []
  readonly #tick: Ticker = (dt) => this.#step(dt)
  #options: GlassBadgeOptions
  #glass: Glass | null = null
  #destroyed = false
  #visible = false
  #hovered = false
  #drawn = false
  #offset = 0
  #rate = 1

  constructor(element: HTMLElement, options: GlassBadgeOptions) {
    const win = element.ownerDocument.defaultView
    if (win === null) throw new Error('A badge needs a window')
    this.#element = element
    this.#loop = loopOf(win)
    this.#options = options
    this.#written = new Written(element)
    this.#written.set([['data-glass-badge', '']])
    this.#parts = buildParts(element)
    this.#render()
    this.#listen(win)
    this.#sync()
  }

  get tier(): GlassTier {
    return this.#glass?.tier ?? 'css'
  }

  update(options: GlassBadgeOptions): void {
    if (this.#destroyed) return
    this.#options = { ...this.#options, ...options }
    this.#render()
    this.#sync()
    this.#repaint()
    // A still badge given a label (or an empty label given text, or a speed) starts to flow.
    this.#kick()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    badges.delete(this.#element)
    for (const off of this.#offs) off()
    this.#loop.remove(this.#tick)
    this.#glass?.destroy()
    this.#glass = null
    dropParts(this.#parts)
    delete this.#element.dataset['glassBadgeVariant']
    this.#written.restore()
  }

  /** The element's text, its attributes and the CSS badge, for these options. */
  #render(): void {
    this.#written.set(renderParts(this.#element, this.#parts, this.#options))
  }

  /** The glass is there while the badge is (a hidden badge has no size to draw). */
  #sync(): void {
    const hidden = badgeHidden(this.#options)
    if (hidden && this.#glass !== null) {
      this.#glass.destroy()
      this.#glass = null
      this.#drawn = false
      this.#loop.remove(this.#tick)
    }
    if (hidden || this.#glass !== null) return
    this.#paint()
    const { tier } = this.#options
    this.#glass = createGlass(this.#element, {
      kind: 'badge',
      backdrop: this.#parts.picture,
      ...(tier === undefined ? {} : { tier }),
    })
  }

  /** What changes the picture: the badge's size, the theme, the fonts, the motion preference. */
  #listen(win: Window): void {
    const element = this.#element
    const doc = element.ownerDocument
    const resize = new ResizeObserver(() => {
      this.#repaint()
    })
    resize.observe(element)
    const seen = new IntersectionObserver(([entry]) => {
      this.#visible = entry?.isIntersecting === true
      this.#kick()
    })
    seen.observe(element)
    // The glass draws once it has a picture: its tier flips on the element, which starts the flow.
    const tier = new MutationObserver(() => {
      this.#drawn = element.dataset['glassTier'] === 'webgl2'
      this.#kick()
    })
    tier.observe(element, { attributes: true, attributeFilter: ['data-glass-tier'] })
    const reduced = win.matchMedia('(prefers-reduced-motion: reduce)')
    const motion = (): void => {
      this.#repaint()
      this.#kick()
    }
    reduced.addEventListener('change', motion)
    const theme = watchTheme(doc, win, () => {
      this.#repaint()
    })
    void doc.fonts.ready.then(() => {
      if (!this.#destroyed) this.#repaint()
    })
    this.#offs.push(() => {
      resize.disconnect()
      seen.disconnect()
      tier.disconnect()
      reduced.removeEventListener('change', motion)
      theme()
    }, this.#hover())
  }

  /** The flow speeds up while the pointer is over the badge's positioned parent. */
  #hover(): () => void {
    const parent = this.#element.offsetParent
    if (!(parent instanceof HTMLElement)) return () => {}
    const enter = (event: PointerEvent): void => {
      if (event.pointerType === 'mouse') this.#hovered = true
      this.#kick()
    }
    const leave = (): void => {
      this.#hovered = false
    }
    parent.addEventListener('pointerenter', enter)
    parent.addEventListener('pointerleave', leave)
    return () => {
      parent.removeEventListener('pointerenter', enter)
      parent.removeEventListener('pointerleave', leave)
    }
  }

  /** Whether the picture moves: a label that flows, at a speed, drawn, on screen, and no reduced motion. */
  #flowing(): boolean {
    return (
      !this.#destroyed &&
      this.#drawn &&
      this.#visible &&
      this.#glass !== null &&
      variantOf(this.#options) === 'label' &&
      badgeText(this.#options) !== '' &&
      this.#options.speed !== 0 &&
      !this.#loop.still
    )
  }

  #kick(): void {
    if (this.#flowing()) this.#loop.request(this.#tick)
  }

  /** A frame of the flow: the picture moves on, and the glass is told. True asks for the next frame. */
  #step(dt: number): boolean {
    if (!this.#flowing()) return false
    this.#rate += ((this.#hovered ? HOVER_SPEED : 1) - this.#rate) * Math.min(1, dt * HOVER_ACCEL)
    this.#offset += dt * (this.#options.speed ?? 0.4) * this.#rate
    this.#repaint()
    return true
  }

  /** Paints the picture again, and tells the glass. */
  #repaint(): void {
    if (this.#destroyed || this.#glass === null) return
    if (this.#paint()) redrawBackdrop(this.#parts.picture)
  }

  /** Lays out and paints the picture the glass draws from. False where the badge has no size. */
  #paint(): boolean {
    return paintPicture(this.#parts.picture, this.#element, this.#options, {
      offset: this.#offset,
      still: this.#loop.still,
    })
  }
}
