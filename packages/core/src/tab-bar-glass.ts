/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/**
 * The glass of a tab bar on the page. The bar itself is button glass that this moves and stretches (own-motion.ts); the
 * selection is a pill of glass.css's while it rests, and lifts into a lens under a press: a second canvas over the bar,
 * drawn after it on the same frame. While the selection moves, the pill is an element of its own that a clip shapes, so
 * no frame lays the page out. At rest there is no lens, no picture and no frame.
 */

import { acquire, release } from './canvas.ts'
import { attachAnyBackdrop } from './dom-backdrop.ts'
import { loopOf, type FrameLoop } from './frames.ts'
import type { Pressable } from './interaction.ts'
import type { OwnMotion, OwnView } from './own-motion.ts'
import type { Pulled } from './pull.ts'
import { pageOf, type Lit } from './switch-page.ts'
import { COVERS, heightOf, measureBar } from './tab-bar-lens.ts'
import { TabBarMotion, type Point, type TabBarFrame, type TabBarSize } from './tab-bar-motion.ts'
import { listenBar, type Pressed } from './tab-bar-pointer.ts'
import { BarLens } from './tab-bar-view.ts'
import { chosenOf, tabsOf } from './tabs-dom.ts'
import type { SelectionGlass } from './tabs-view.ts'
import type { BackdropSource, Renderer } from './webgl.ts'

export type BarGlassOptions = { backdrop: BackdropSource | string; tint: number | undefined; live: boolean }

/** The moving pill's element reaches this far past the bar, so that its clip never does (px). */
const PILL_ROOM = 24
const REST: Pulled = { translate: '', scale: '', moving: false }

/** The glass on `root`; null where there is no WebGL2. `onDrawn` hears whether it is on screen. */
export function barGlass(
  root: HTMLElement,
  options: BarGlassOptions,
  onDrawn: (drawn: boolean) => void,
): SelectionGlass | null {
  const doc = root.ownerDocument
  const win = doc.defaultView
  const renderer = win === null ? null : acquire(doc, win)
  return win === null || renderer === null ? null : new BarGlass(root, win, renderer, options, onDrawn)
}

class BarGlass implements SelectionGlass, OwnMotion, Pressed, Lit {
  readonly room = 0.18
  readonly flash = 0.25
  shift: Point = { x: 0, y: 0 }
  stretch: readonly [number, number] = [1, 1]
  readonly #root: HTMLElement
  readonly #win: Window
  readonly #loop: FrameLoop
  readonly #lens: BarLens
  readonly #pill: HTMLElement
  readonly #motion: TabBarMotion
  readonly #offs: (() => void)[]
  #size: TabBarSize
  /** The frame the bar is on, while anything of it is held or on its way. */
  #now: TabBarFrame | null = null
  #glass: Pressable | null = null
  /** The glass is drawn, and the bar is on screen: a selection can lift and slide. */
  #drawn = false
  #visible = false

  constructor(
    root: HTMLElement,
    win: Window,
    renderer: Renderer,
    options: BarGlassOptions,
    onDrawn: (drawn: boolean) => void,
  ) {
    const doc = root.ownerDocument
    this.#root = root
    this.#win = win
    this.#loop = loopOf(win)
    this.#pill = doc.createElement('span')
    this.#pill.dataset['glassPill'] = ''
    // (Not one of the labels the lens magnifies.)
    this.#pill.dataset['glassSkip'] = ''
    this.#pill.setAttribute('aria-hidden', 'true')
    root.append(this.#pill)
    this.#lens = new BarLens(root, this.#pill, renderer, win, this.poke)
    this.#size = measureBar(this.#root)
    this.#motion = new TabBarMotion(this.#size, Math.max(0, chosenOf(this.#root)))
    const off = attachAnyBackdrop(root, options.backdrop, {
      refraction: undefined,
      tint: options.tint,
      shadow: undefined,
      live: options.live,
      interactive: true,
      pull: false,
      card: null,
      field: null,
      badge: false,
      droplet: false,
      own: this,
      onDrawn: (drawn) => {
        this.#drawn = drawn
        onDrawn(drawn)
      },
      onGlass: (glass) => {
        this.#glass = glass
      },
    })
    this.#offs = [...(off === null ? [] : [off]), ...this.#listen()]
  }

  #listen(): (() => void)[] {
    const root = this.#root
    const page = pageOf(root.ownerDocument, this.#loop)
    page.views.add(this)
    const seen = new IntersectionObserver((entries) => {
      this.#visible = entries.at(-1)?.isIntersecting ?? false
    })
    seen.observe(root)
    const resize = new ResizeObserver(() => {
      if (root.offsetWidth !== this.#size.w || root.offsetHeight !== this.#size.h) this.#layout()
    })
    resize.observe(root)
    return [
      listenBar(root, this.#win, this),
      () => {
        seen.disconnect()
        resize.disconnect()
        page.views.delete(this)
        if (page.views.size === 0) page.stop()
      },
    ]
  }

  /** The bar has another size, or other tabs: the selection goes to where its tab is now. */
  #layout(): void {
    this.#size = measureBar(this.#root)
    this.#motion.layout(this.#size)
    this.#lens.relabel()
    if (this.#now === null) this.#motion.rest(this.#motion.selected)
  }

  sync(slide: boolean): void {
    const i = chosenOf(this.#root)
    const motion = this.#motion
    if (!slide && this.#now !== null) this.#layout()
    if (i < 0 || motion.held || i === motion.selected) return
    if (!slide || !this.#drawn || !this.#visible || this.#loop.still) {
      motion.rest(i)
      this.#stop()
      return
    }
    if (this.#now === null) this.#settle(motion.selected)
    motion.select(i)
    this.#run()
  }

  // (A tab bar lies in a row.)
  turn(): void {}

  /** Still until now: the bar may have changed since it last moved. */
  #settle(i: number): void {
    this.#layout()
    this.#motion.rest(i)
  }

  press(at: Point): Point | null {
    if (!this.#drawn || !this.#visible || this.#loop.still) return null
    if (this.#now === null) this.#settle(Math.max(0, chosenOf(this.#root)))
    this.#lens.relabel()
    const rect = this.#root.getBoundingClientRect()
    const corner = {
      x: rect.left + rect.width / 2 - this.shift.x - this.#size.w / 2,
      y: rect.top + rect.height / 2 - this.shift.y - this.#size.h / 2,
    }
    if (!this.#motion.press({ x: at.x - corner.x, y: at.y - corner.y })) return null
    this.#run()
    return corner
  }

  move(to: Point): void {
    this.#motion.move(to)
    this.#run()
  }

  release(chose: boolean): boolean {
    const i = this.#motion.release(chose)
    this.#run()
    const tab = tabsOf(this.#root)[i]
    if (chose && tab !== undefined && i !== chosenOf(this.#root)) {
      tab.click()
      // A choice its owner turned down: the selection goes back.
      this.#win.requestAnimationFrame(() => {
        this.sync(true)
      })
    }
    return chose
  }

  readonly poke = (): void => {
    if (this.#now !== null) this.#glass?.wake()
  }

  // (The lens is lit by a pointer alone.)
  keyed(): void {}

  lifted(): void {
    this.#lens.light.light.press = false
    this.poke()
  }

  #run(): void {
    this.#lens.lay()
    this.#glass?.wake()
  }

  step(dt: number, still: boolean): Pulled {
    const motion = this.#motion
    if (still && this.#now !== null) {
      motion.release(false)
      motion.rest(Math.max(0, chosenOf(this.#root)))
    }
    const f = motion.step(dt)
    if (!f.moving) {
      const was = this.#now !== null
      this.#stop()
      return { ...REST, moving: was }
    }
    this.#now = f
    const { bar } = f
    this.shift = { x: bar.x, y: bar.y }
    this.stretch = [bar.sx, bar.sy]
    return {
      translate: `${bar.x.toFixed(3)}px ${bar.y.toFixed(3)}px`,
      scale: `${bar.sx.toFixed(5)} ${bar.sy.toFixed(5)}`,
      moving: this.#lens.light.step(dt, this.#size.w, false) || !f.still,
    }
  }

  /** The pill where the selection is on this frame, and how much of it the lens has taken over. */
  #place(f: TabBarFrame): void {
    const { lens, up } = f
    const { w, h } = this.#size
    const top = (h - heightOf(f, h)) / 2 + PILL_ROOM
    const left = lens.x - lens.w / 2 + PILL_ROOM
    const right = w - lens.x - lens.w / 2 + PILL_ROOM
    const at = `${top.toFixed(2)}px ${right.toFixed(2)}px ${top.toFixed(2)}px ${left.toFixed(2)}px`
    this.#pill.style.cssText = `clip-path:inset(${at} round 999px);opacity:${(1 - up).toFixed(3)}`
    const { dataset } = this.#root
    if (!('glassSliding' in dataset)) dataset['glassSliding'] = ''
    if (up >= COVERS !== 'glassMoving' in dataset) {
      if (up >= COVERS) dataset['glassMoving'] = ''
      else delete dataset['glassMoving']
    }
  }

  drawn(view: OwnView): void {
    if (this.#now === null) return
    this.#place(this.#now)
    this.#lens.show(this.#now, this.#size, view)
  }

  /** The selection is in its pill: glass.css shows it, and nothing of the lens is kept. */
  #stop(): void {
    if (this.#now === null) return
    this.#now = null
    this.shift = { x: 0, y: 0 }
    this.stretch = [1, 1]
    const { dataset } = this.#root
    delete dataset['glassSliding']
    delete dataset['glassMoving']
    this.#pill.removeAttribute('style')
    this.#lens.clear()
    this.#glass?.wake()
  }

  reset(): void {
    if (this.#now === null) return
    this.#motion.release(false)
    this.#motion.rest(this.#motion.selected)
    this.#stop()
  }

  destroy(): void {
    this.reset()
    for (const off of this.#offs) off()
    this.#pill.remove()
    this.#lens.canvas.remove()
    release(this.#root.ownerDocument, this.#win)
  }
}
