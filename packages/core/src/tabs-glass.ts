/*!
 * Ported from Liquid Glass UI's GlassLens and engine (github.com/bilalgursen/liquid-glass, ce60ac1).
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The lens of tabs on the page: the canvas that the renderer every glass of the page shares draws it
 * into, which goes along with the lens (lens-part.ts), and what feeds it. The tabs paint their own
 * track and labels into a 2D canvas (tabs-picture.ts), which is the lens's backdrop: nothing of the
 * page is read. The lens is out while it travels or is pressed (tabs-session.ts); the rest of the time
 * the flat highlight shows and the canvas is empty.
 */

import { release } from './canvas.ts'
import { loopOf, whenIdle, type FrameLoop, type Ticker } from './frames.ts'
import { deviceHeight, deviceWidth, type LookInput } from './look.ts'
import { beamOf, pageOf, watchScreen, type Lit } from './switch-page.ts'
import { canvasOf, lensOf, placeOf, type LensCanvas, type LensScene } from './tabs-lens.ts'
import { Measure } from './tabs-measure.ts'
import { Pictures } from './tabs-picture.ts'
import { listenPointer } from './tabs-pointer.ts'
import { Session, type Option } from './tabs-session.ts'
import type { Renderer } from './webgl.ts'

/** Tabs' lens: draws while the lens is out. `onDrawn` hears whether the glass is on screen (the tier is webgl2 then). */
export class TabsGlass implements Lit {
  readonly #root: HTMLElement
  readonly #win: Window
  readonly #renderer: Renderer
  readonly #loop: FrameLoop
  readonly #canvas: HTMLCanvasElement
  readonly #pictures: Pictures
  /** The canvas's size while the lens is out, in device px (0: it is in). */
  readonly #room = { width: 0, height: 0 }
  readonly #measure: Measure
  readonly #session: Session
  readonly #offs: (() => void)[]
  readonly #onDrawn: (drawn: boolean) => void
  #dirty = true
  #drawn = false
  #frame = ''
  #destroyed = false

  constructor(root: HTMLElement, renderer: Renderer, vertical: boolean, onDrawn: (drawn: boolean) => void) {
    const doc = root.ownerDocument
    const win = doc.defaultView
    if (win === null) throw new Error('createTabs: the element is not in a window')
    this.#root = root
    this.#win = win
    this.#renderer = renderer
    this.#onDrawn = onDrawn
    this.#loop = loopOf(win)
    this.#canvas = doc.createElement('canvas')
    this.#canvas.setAttribute('aria-hidden', 'true')
    this.#canvas.dataset['glassLens'] = ''
    // A canvas starts 300 by 150: this one holds nothing until the lens is out.
    this.#canvas.width = this.#canvas.height = 0
    this.#pictures = new Pictures(doc)
    root.append(this.#canvas)
    this.#measure = new Measure(root, win)
    this.#session = new Session({ root, wake: this.poke, still: () => this.#loop.still, options: this.#options })
    this.#session.vertical = vertical
    pageOf(doc, this.#loop).views.add(this)
    this.#loop.lean(this.#tick)
    this.#offs = this.#listen()
    this.sync(false)
    if (renderer.cold) whenIdle(win, this.#warm)
  }

  /** The page is idle, and no lens has been out on it: its first one is made ready (Renderer.warm). */
  readonly #warm = (): void => {
    const { target, active } = this.#session
    if (this.#destroyed || active || target === null || this.#loop.still || !this.#renderer.cold) return
    const { scene, box } = this.#scene(target)
    this.#pictures.fit(box, scene.dpr)
    if (this.#paint(box, scene.dpr)) this.#renderer.warm([this.#pictures.back, this.#pictures.front])
    this.#pictures.release()
  }

  /** The tabs lie the other way now. */
  turn(vertical: boolean): void {
    this.#session.vertical = vertical
  }

  /** The tab list's tabs, from its corner (the rectangle of the list is read once for all of them). */
  readonly #options = (): Option[] => {
    const a = this.#root.getBoundingClientRect()
    return [...this.#root.querySelectorAll<HTMLElement>('[role="tab"]')].map((el) => {
      const b = el.getBoundingClientRect()
      return { el, x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, w: b.width, h: b.height }
    })
  }

  #listen(): (() => void)[] {
    const root = this.#root
    const idle = (): void => {
      // A colour has settled: the labels are painted again, and the selected one's colour is read.
      if (!this.#session.active) this.#measure.read(root, false)
      this.#dirty = true
      this.poke()
    }
    root.addEventListener('transitionend', idle)
    const resize = new ResizeObserver(() => {
      this.#measure.glassChanged()
      this.#dirty = true
      if (!this.#session.active) this.sync(false)
    })
    resize.observe(root)
    return [
      listenPointer(this.#session),
      watchScreen(root, (visible) => {
        if (visible === null) this.#measure.pageChanged()
        else this.#session.visible = visible
        this.#dirty = true
        this.poke()
      }),
      this.#renderer.onContext((lost) => {
        if (lost) this.#session.lost()
        this.#dirty = true
        this.#shown(false)
      }),
      () => {
        root.removeEventListener('transitionend', idle)
        resize.disconnect()
      },
    ]
  }

  /** The selection or the layout changed: the lens goes to the selected tab, travelling there with `slide`. */
  sync(slide: boolean): void {
    if (this.#destroyed) return
    const s = this.#session
    const before = this.#measure.selected
    const wasActive = s.active
    s.select(this.#measure.read(this.#root, s.active), slide)
    // The lens leaves the old tab's label colour: the new tab's is still on its way.
    if (!wasActive && s.active) this.#measure.selected = before
    this.#dirty = true
    this.poke()
  }

  /** Something may have changed: the next frame looks. */
  readonly poke = (): void => {
    this.#loop.request(this.#tick)
  }

  keyed(): void {
    // (A lens is lit by a pointer: keys move it at once, and light nothing.)
  }

  /** The held pointer let go: the light under it sinks. */
  lifted(): void {
    this.#session.motion.light.press = false
    this.poke()
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    this.#session.lost()
    for (const off of this.#offs.toReversed()) off()
    const doc = this.#root.ownerDocument
    const page = pageOf(doc, this.#loop)
    page.views.delete(this)
    if (page.views.size === 0) page.stop()
    this.#loop.remove(this.#tick)
    this.#renderer.forget(this.#canvas)
    this.#renderer.forget(this.#pictures.front)
    this.#canvas.remove()
    release(doc, this.#win)
  }

  #shown(drawn: boolean): void {
    if (drawn === this.#drawn) return
    this.#drawn = drawn
    this.#onDrawn(drawn)
  }

  readonly #tick: Ticker = (dt) => {
    const s = this.#session
    if (this.#destroyed) return false
    const moving = s.step(dt)
    if (!s.active) {
      // The lens is not out: the canvas is empty.
      if (this.#frame !== '') {
        this.#renderer.forget(this.#canvas)
        this.#renderer.forget(this.#pictures.front)
        // A canvas of no size holds nothing: the tabs hold no picture while the lens is in.
        this.#canvas.width = 0
        this.#room.width = this.#room.height = 0
        this.#pictures.release()
        this.#frame = ''
        this.#dirty = true
      }
      return moving
    }
    if (this.#renderer.lost || !s.visible) return moving
    return this.#draw() || moving
  }

  /** What the lens is drawn from, unlit, on the tab `target`, and its whole canvas. */
  #scene(target: LensScene['target']): { scene: LensScene; box: LensCanvas } {
    const { color, surface } = this.#measure
    const light = { lightDir: [0, -1] as const, lightMix: 0, light: undefined, glow: undefined }
    const list = { width: this.#root.offsetWidth, height: this.#root.offsetHeight }
    const scene: LensScene = { target, list, color, surface, dpr: this.#win.devicePixelRatio, light }
    return { scene, box: canvasOf(this.#session.state, scene) }
  }

  /** Draws the lens on this frame. True while its light asks for more. */
  #draw(): boolean {
    const s = this.#session
    const m = this.#measure
    const target = s.target
    if (target === null) return false
    const { scene, box } = this.#scene(target)
    const { dpr } = scene
    const lens = lensOf(s.state, scene, box)
    if (lens === null) return false
    const rect = this.#root.getBoundingClientRect()
    const at = { hx: lens.hx, hy: lens.hy, cx: rect.left + s.state.x.x, cy: rect.top + s.state.y.x }
    const pose = s.pose(at, beamOf(this.#root.ownerDocument), this.#loop.cursor, m.surface)
    Object.assign(lens, { lightDir: pose.lightDir, lightMix: pose.lightMix, light: pose.light, glow: s.landing.glow() })
    if (this.#pictures.fit(box, dpr)) this.#dirty = true
    if (this.#dirty && this.#paint(box, dpr)) this.#dirty = false
    const look: LookInput = { width: box.width, height: box.height, dpr, radius: 0, surface: m.surface, lens }
    const size = { width: deviceWidth(look), height: deviceHeight(look) }
    const { part, style } = placeOf(lens, { state: s.state, scene, box }, size, this.#room, this.#root)
    look.part = part
    if (this.#canvas.getAttribute('style') !== style) this.#canvas.setAttribute('style', style)
    const key = JSON.stringify(look)
    if (key !== this.#frame) {
      const result = this.#renderer.draw(
        this.#canvas,
        this.#pictures.back,
        this.#pictures.job(look, box, lens.reflectionHeight),
      )
      this.#frame = result === 'drawn' ? key : ''
      this.#resolved(result)
    }
    return s.motion.light.glow.x > 0 || s.landing.lit
  }

  /** Paints the tabs into the lens's pictures. */
  #paint(box: { left: number; top: number; width: number; height: number }, dpr: number): boolean {
    const m = this.#measure
    const [r, g, b] = m.surface
    const surface = `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`
    const painted = this.#pictures.paint(
      this.#root,
      box,
      dpr,
      { selected: m.selected, through: m.through, surface },
      this.poke,
    )
    if (!painted) return false
    this.#renderer.invalidate(this.#pictures.back)
    this.#renderer.invalidate(this.#pictures.front)
    this.#frame = ''
    return true
  }

  /** What the renderer did: the flat highlight hides once the lens has drawn, and returns when it cannot. */
  #resolved(result: string): void {
    if (result === 'pending') this.poke()
    else if (result === 'drawn') this.#session.drawn()
    else this.#session.lost()
    if (result !== 'pending') this.#shown(result === 'drawn')
  }
}
