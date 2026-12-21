/*!
 * Ported from Liquid Glass UI's GlassSlideToConfirm and engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The thumb of a slide to confirm, drawn as glass: a canvas over the track, a lens (slide-look.ts) on
 * the renderer of the webgl2 tier over a picture of the track beneath it (slide-picture.ts), lit by
 * the pointer as a glass is and by the success light (slide-flash.ts). It is on while the slide is
 * visible and the page asks for motion; until it has drawn, and where it cannot, the css tier's
 * disc is the thumb.
 */

import { acquire, glassCanvas, listen, release } from './canvas.ts'
import type { FrameLoop } from './frames.ts'
import { interact, type Pressable } from './interaction.ts'
import { Motion } from './motion.ts'
import { SuccessLight } from './slide-flash.ts'
import {
  coloursOf,
  jobOf,
  lookOf,
  roomOf,
  type Colours,
  type GlassFrame,
  type Making,
  type Room,
} from './slide-lookof.ts'
import type { Slide, SlideState } from './slide-motion.ts'
import type { Parts } from './slide-options.ts'
import { AroundPicture, loadPainter, paintTrack } from './slide-picture.ts'
import { watchTheme } from './styles.ts'

type Renderer = NonNullable<ReturnType<typeof acquire>>

export type { GlassFrame } from './slide-lookof.ts'

type Painters = Awaited<ReturnType<typeof loadPainter>>

export class SlideGlass {
  readonly #root: HTMLElement
  readonly #parts: Parts
  readonly #loop: FrameLoop
  readonly #renderer: Renderer
  readonly #win: Window
  readonly #canvas: HTMLCanvasElement
  readonly #picture: HTMLCanvasElement
  readonly #motion = new Motion()
  readonly #light = new SuccessLight()
  /** A surface: it takes the light under a press, and nothing else of a button's. */
  readonly #pressable: Pressable
  readonly #offs: (() => void)[]
  readonly #wake: () => void
  /** With `mirror`: the page around the track, painted by itself. */
  readonly #around: AroundPicture
  readonly #mirror: () => boolean
  #paint: Painters | null = null
  #on = false
  #seen: SlideState = 'idle'
  #lost = false
  #refused = false
  #shown = false
  #stale = true
  #last = ''
  #colors: Colours = { color: [1, 1, 1], fill: [0.2, 0.57, 1], surface: [1, 1, 1] }

  /** Null where WebGL2 is not there. */
  static create(
    root: HTMLElement,
    parts: Parts,
    loop: FrameLoop,
    wake: () => void,
    mirror: () => boolean,
  ): SlideGlass | null {
    const win = root.ownerDocument.defaultView
    const renderer = win === null ? null : acquire(root.ownerDocument, win)
    if (win === null || renderer === null) return null
    return new SlideGlass(root, parts, loop, renderer, win, wake, mirror)
  }

  private constructor(
    root: HTMLElement,
    parts: Parts,
    loop: FrameLoop,
    renderer: Renderer,
    win: Window,
    wake: () => void,
    mirror: () => boolean,
  ) {
    this.#mirror = mirror
    this.#root = root
    this.#parts = parts
    this.#loop = loop
    this.#renderer = renderer
    this.#win = win
    this.#canvas = glassCanvas(root)
    // (Out of the layout until it has drawn: a canvas has a box of 300 x 150 until its first draw writes its own.)
    this.#canvas.style.display = 'none'
    this.#picture = root.ownerDocument.createElement('canvas')
    this.#around = new AroundPicture(root.ownerDocument, {
      leave: [this.#canvas, parts.thumb],
      wake,
      painted: () => {
        this.#renderer.invalidate(this.#around.canvas)
        this.#stale = true
      },
    })
    this.#wake = wake
    this.#pressable = { element: root, motion: this.#motion, pull: null, wake, surface: true }
    root.addEventListener('keydown', this.#keys)
    this.#offs = [
      () => {
        root.removeEventListener('keydown', this.#keys)
      },
      interact(this.#pressable, loop),
      watchTheme(root.ownerDocument, win, this.#themed),
      listen(win, 'resize', this.#changed),
      renderer.onContext(this.#context),
    ]
    // (A painter that does not load leaves the thumb to the css tier.)
    loadPainter().then(
      (paint) => {
        this.#paint = paint
        wake()
      },
      () => {
        this.#paint = null
      },
    )
  }

  /** Space or Enter on the focused thumb lights the middle of its glass while the key is down. */
  readonly #keys = (event: KeyboardEvent): void => {
    if ((event.key !== ' ' && event.key !== 'Enter') || event.repeat || this.#parts.input.disabled) return
    this.#motion.lightKey()
    this.#wake()
  }

  readonly #themed = (): void => {
    this.read()
    this.#wake()
  }

  readonly #context = (lost: boolean): void => {
    this.#lost = lost
    if (lost) this.#hide()
    else {
      this.#stale = true
      this.#wake()
    }
  }

  /** The glass is on: the lens draws the thumb. */
  get on(): boolean {
    return this.#on
  }

  /** The glass has drawn, and the css disc is out. */
  get shown(): boolean {
    return this.#shown
  }

  /** The slide asks for the glass: it comes on once it can draw. */
  start(visible: boolean): void {
    if (this.#on || !visible || this.#refused || this.#lost || this.#paint === null || this.#loop.still) return
    this.read()
    this.#on = true
  }

  /** Reduced motion, or the glass is gone: the css disc is the thumb. */
  stop(slide: Slide): void {
    if (!this.#on) return
    this.#on = false
    slide.press.x = slide.press.v = 0
    this.#hide()
  }

  /** The colours the thumb is drawn in: its own, the fill's (a success takes it) and the surface's. Read again when the theme changes. */
  read(): void {
    this.#colors = coloursOf(this.#root, this.#parts.disc, this.#parts.done)
    this.#stale = true
    this.#around.refresh()
  }

  /** What the track shows beneath the thumb has changed. */
  refresh(): void {
    this.#stale = true
  }

  readonly #changed = (): void => {
    this.#stale = true
    this.#wake()
  }

  /** The success: the thumb is lit once, briefly. */
  celebrate(): void {
    this.#light.light()
  }

  /** The lights step. True while they change. */
  step(dt: number, still: boolean): boolean {
    return this.#motion.step(dt, this.#root.offsetWidth, still) || this.#light.step(dt, still)
  }

  /**
   * Draws the thumb on this frame, after the slide's frame is written: its picture (painted again
   * when the track beneath it changed) and its lens. True while the lights still change.
   */
  draw(g: GlassFrame): boolean {
    if (!this.#on || this.#paint === null) return false
    const { geo } = g
    const dpr = Math.min(this.#win.devicePixelRatio, 2)
    // (The canvas has room to spill from the frame after the state changes: theirs is sized by a render that follows it.)
    const box = this.#root.getBoundingClientRect()
    // (Room to the right only as far as the page goes: a canvas past its edge would widen the page.)
    const room = roomOf(geo.d, this.#seen, this.#root.ownerDocument.documentElement.clientWidth - box.right)
    this.#seen = g.state
    const canvasW = geo.width + room.x + room.right
    const canvasH = geo.height + room.top + room.bottom
    let around: Making['around']
    if (this.#mirror()) around = this.#around.take(this.#paint.around, g, box, room, canvasW, canvasH)
    else this.#around.clear()
    const { look, relit } = lookOf({
      g,
      room,
      dpr,
      box,
      colours: this.#colors,
      cursor: this.#loop.cursor,
      motion: this.#motion,
      pressable: this.#pressable,
      glow: this.#light.glow(geo.d) ?? undefined,
      around,
    })
    this.#place(room, canvasW, canvasH)
    if (g.repaint || this.#stale) {
      const size = { width: canvasW, height: canvasH, dpr, left: room.x, top: room.top }
      const hooks = { leave: [this.#canvas, this.#parts.thumb], stale: this.#changed }
      if (!paintTrack(this.#paint.paint, this.#picture, this.#root, size, hooks)) return false
      this.#renderer.invalidate(this.#picture)
    }
    const job = jobOf(look, canvasW, canvasH, around, this.#around.canvas)
    const key = JSON.stringify(job)
    if (key !== this.#last || this.#stale) {
      this.#stale = false
      const result = this.#renderer.draw(this.#canvas, this.#picture, job)
      if (result === 'pending') this.#stale = true
      else if (result === 'drawn') this.#last = key
      else this.#refuse(result)
      if (result === 'drawn') this.#show(g)
    }
    return relit || this.#light.lit
  }

  #place(room: Room, width: number, height: number): void {
    const style = this.#canvas.style
    style.left = `${-room.x}px`
    style.top = `${-room.top}px`
    style.width = `${width}px`
    style.height = `${height}px`
  }

  /** The first frame drawn takes the css disc out; the icon takes the fill's text colour while the glass is clear. */
  #show(g: GlassFrame): void {
    const { dataset } = this.#root
    const landing = g.slide.locked && g.input === 'none' && !g.fill && g.slide.press.x > 0.5
    if (!this.#shown) {
      this.#shown = true
      this.#canvas.style.display = ''
      dataset['glassMoving'] = ''
      dataset['glassTier'] = 'webgl2'
      if (g.input !== 'none' || g.slide.press.x > 0.05) dataset['glassTraveling'] = ''
    } else if (!g.slide.open && !landing) delete dataset['glassTraveling']
    else dataset['glassTraveling'] = ''
  }

  /** The GPU would not take the picture, or the context is gone: the css tier keeps the thumb. */
  #refuse(result: string): void {
    if (result === 'lost') return
    this.#refused = true
    this.#on = false
    this.#hide()
  }

  destroy(): void {
    for (const off of this.#offs) off()
    this.#renderer.forget(this.#canvas)
    this.#canvas.remove()
    release(this.#root.ownerDocument, this.#win)
  }

  #hide(): void {
    this.#shown = false
    this.#last = ''
    delete this.#root.dataset['glassMoving']
    delete this.#root.dataset['glassTraveling']
    this.#root.dataset['glassTier'] = 'css'
    this.#canvas.style.display = 'none'
  }
}
