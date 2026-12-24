/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/** The lens of a tab bar on the page: a canvas over the bar, drawn after it on the same frame, with the light a press lays on it. */

import { loopOf, type FrameLoop } from './frames.ts'
import type { LookInput, Rgb } from './look.ts'
import type { Box } from './mapping.ts'
import { Motion } from './motion.ts'
import type { OwnView } from './own-motion.ts'
import { poseOf } from './pose.ts'
import { resolveRgba, surfaceOf, type Rgba } from './styles.ts'
import { beamOf } from './switch-page.ts'
import { Labels } from './tab-bar-labels.ts'
import {
  canvasOf,
  centreOf,
  COVERS,
  heightOf,
  lensOf,
  regionsOf,
  SHOWS,
  type BarScene,
  type BarSize,
} from './tab-bar-lens.ts'
import type { TabBarFrame } from './tab-bar-motion.ts'
import { TAB_BAR_SHADER, tabBarFragment } from './tab-bar-shader.ts'
import type { Renderer } from './webgl.ts'

const ROOMLESS = { x: 0, top: 0, bottom: 0 }

export class BarLens {
  readonly canvas: HTMLCanvasElement
  /** The light under a press is the lens's: a bar lit all along its row would go white. */
  readonly light: Motion = new Motion()
  readonly #root: HTMLElement
  readonly #pill: HTMLElement
  readonly #renderer: Renderer
  readonly #win: Window
  readonly #loop: FrameLoop
  readonly #poke: () => void
  readonly #labels: Labels
  /** The pill's colour, and the colour the bar sits on: read once a press. */
  #colours: { pill: Rgba; surface: Rgb } | null = null
  /** What the canvas shows, and its opacity. */
  #shown = ''
  #opacity = ''

  /** On the bar `root`, whose moving pill (`pill`) has the colours; `poke` asks for the next frame. */
  constructor(root: HTMLElement, pill: HTMLElement, renderer: Renderer, win: Window, poke: () => void) {
    const doc = root.ownerDocument
    this.#root = root
    this.#pill = pill
    this.#renderer = renderer
    this.#win = win
    this.#loop = loopOf(win)
    this.#poke = poke
    this.#labels = new Labels(doc)
    renderer.learn(TAB_BAR_SHADER, tabBarFragment())
    this.canvas = doc.createElement('canvas')
    this.canvas.dataset['glassLens'] = ''
    this.canvas.setAttribute('aria-hidden', 'true')
    this.canvas.width = this.canvas.height = 0
    root.append(this.canvas)
  }

  /** The labels or their colours may have changed: painted again before they are next shown. */
  relabel(): void {
    this.#labels.stale = true
    this.#colours = null
  }

  /** The lens lies on the bar's glass, which is copied for it from the bar's next frame on. */
  lay(): void {
    const glass = this.#root.querySelector<HTMLCanvasElement>(':scope > [data-glass-canvas]')
    if (glass !== null) this.#renderer.lay(this.canvas, glass)
  }

  /** Shows the lens as it is on this frame, over the bar as `view` has it. */
  show(f: TabBarFrame, size: BarSize, view: OwnView): void {
    if (f.up >= SHOWS && !this.#draw(f, size, view)) return
    const opacity = f.up < SHOWS ? '0' : Math.min(1, f.up / COVERS).toFixed(3)
    if (opacity !== this.#opacity) this.canvas.style.opacity = opacity
    this.#opacity = opacity
  }

  /** The lens is in: nothing of it is kept. */
  clear(): void {
    this.canvas.removeAttribute('style')
    this.#renderer.forget(this.canvas)
    this.#renderer.forget(this.#labels.canvas)
    this.canvas.width = this.canvas.height = 0
    this.#labels.release()
    this.#colours = null
    this.#shown = this.#opacity = ''
  }

  /** False where it could not be drawn. */
  #draw(f: TabBarFrame, size: BarSize, view: OwnView): boolean {
    const regions = regionsOf(f, size, view)
    if (regions === null) return false
    const dpr = this.#win.devicePixelRatio
    const box = canvasOf(size)
    const { pill, surface } = (this.#colours ??= this.#read())
    if (this.#labels.stale) this.#paint(box, dpr)
    const { canvas } = view
    const lens = lensOf(f, {
      size,
      glass: { x: canvas.offsetLeft, y: canvas.offsetTop, width: canvas.offsetWidth, height: canvas.offsetHeight },
      pill,
      surface,
      dark: this.#root.dataset['glassTone'] === 'dark',
      dpr,
      light: this.#lit(f, size, view, surface),
    })
    const look: LookInput = { width: box.width, height: box.height, dpr, radius: 0, surface, lens }
    const key = JSON.stringify([regions, look])
    if (key === this.#shown && !view.fresh) return true
    const front = { source: this.#labels.canvas, region: Labels.region(box) }
    const result = this.#renderer.draw(this.canvas, view.source, { ...regions, front, look })
    this.#shown = result === 'drawn' ? key : ''
    if (result === 'pending') this.#poke()
    return result === 'drawn'
  }

  /** The held pointer lights the lens where it came onto it, until it is up, and the rim leans to the mouse. */
  #lit(f: TabBarFrame, size: BarSize, view: OwnView, surface: Rgb): BarScene['light'] {
    const at = centreOf(f, size, view.left, view.top)
    const hx = f.lens.w / 2
    const hy = heightOf(f, size.h) / 2
    const beam = beamOf(this.#root.ownerDocument)
    if (beam !== undefined && beam.id !== -1 && !this.light.light.press && beam.over instanceof Node) {
      const dx = beam.x - at.x
      const dy = beam.y - at.y
      if (this.#root.contains(beam.over) && Math.abs(dx) <= hx && Math.abs(dy) <= hy) {
        this.light.lightAt(dx, dy)
        this.#poke()
      }
    }
    const { cursor } = this.#loop
    const body = { half: [hx, hy] as [number, number], room: ROOMLESS, stretch: [1, 1] as const, pulled: undefined }
    const { lightDir, lightMix, light } = poseOf(this.light, body, surface, {
      dx: cursor.x - at.x,
      dy: cursor.y - at.y,
      mix: cursor.mix,
    })
    return { lightDir, lightMix, light }
  }

  #read(): { pill: Rgba; surface: Rgb } {
    const pill = resolveRgba(getComputedStyle(this.#pill).backgroundColor, this.#root.ownerDocument)
    return { pill, surface: surfaceOf(this.#root.parentElement, this.#win) }
  }

  #paint(box: Box, dpr: number): void {
    this.#labels.paint(this.#root, box, dpr, getComputedStyle(this.#pill).color, () => {
      this.#labels.stale = true
      this.#poke()
    })
    this.#renderer.invalidate(this.#labels.canvas)
    this.#shown = ''
    const { x, y, width, height } = box
    this.canvas.style.cssText = `left:${x}px;top:${y}px;width:${width}px;height:${height}px;opacity:${this.#opacity || '0'}`
  }
}
