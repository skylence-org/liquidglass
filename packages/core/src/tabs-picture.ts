/*!
 * Ported from Liquid Glass UI's GlassLens and engine (github.com/bilalgursen/liquid-glass, ce60ac1).
 * MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * The two pictures the lens of tabs is drawn from, both its own: the tabs painted by themselves
 * (`back`: the track and the labels as the clear lens shows them, on the colour they sit on) and
 * their labels in the selected colour (`front`). The same picture serves as what the rim mirrors of
 * the surroundings (the engine takes a picture of the page there; the tabs hold nothing else), and
 * so the surroundings show as the colour the tabs sit on.
 */

import { reachOfLens } from './lens-look.ts'
import type { LookInput } from './look.ts'
import { AROUND_SCALE } from './look.ts'
import { textureWindow } from './mapping.ts'
import type { Region, RenderJob } from './render-job.ts'
import type { LensCanvas } from './tabs-lens.ts'
import { PAD_X } from './tabs-lens.ts'
import { paintTabs } from './tabs-paint.ts'

export class Pictures {
  readonly back: HTMLCanvasElement
  readonly front: HTMLCanvasElement
  #size = ''

  constructor(doc: Document) {
    this.back = doc.createElement('canvas')
    this.front = doc.createElement('canvas')
  }

  /** Makes both pictures `box` big (at `dpr` pixels to the CSS px); true where that changed them. */
  fit(box: LensCanvas, dpr: number): boolean {
    const width = Math.round(box.width * dpr)
    const height = Math.round(box.height * dpr)
    const size = `${width}x${height}`
    if (size === this.#size) return false
    this.#size = size
    for (const picture of [this.back, this.front]) {
      picture.width = width
      picture.height = height
    }
    return true
  }

  /** The lens is in: the pictures hold nothing until it is out again. */
  release(): void {
    this.back.width = this.back.height = this.front.width = this.front.height = 0
    this.#size = ''
  }

  /** Paints the tab list `root` into both pictures, on `surface` (a CSS colour); `box`: from canvasOf. False where a picture has no context. */
  paint(
    root: HTMLElement,
    box: LensCanvas,
    dpr: number,
    colours: { selected: string; through: (own: string) => string; surface: string },
    redraw: () => void,
  ): boolean {
    const back = this.back.getContext('2d')
    const front = this.front.getContext('2d')
    if (back === null || front === null) return false
    front.setTransform(1, 0, 0, 1, 0, 0)
    front.clearRect(0, 0, front.canvas.width, front.canvas.height)
    // The tabs are painted from the tab list's corner, which is PAD_X in from the picture's.
    for (const ctx of [back, front]) ctx.setTransform(dpr, 0, 0, dpr, PAD_X * dpr, -box.top * dpr)
    paintTabs(back, front, root, colours, redraw)
    return true
  }

  /** The renderer's job for the lens: both pictures whole, and the surroundings the rim reads around them. */
  job(look: LookInput, box: LensCanvas, height: number): RenderJob {
    const whole: Region = {
      window: { x: 0, y: 0, width: 1, height: 1 },
      visible: { x: 0, y: 0, width: 1, height: 1 },
      width: box.width,
      height: box.height,
    }
    const reach = reachOfLens(height)
    const content = { x: 0, y: 0, width: box.width, height: box.height }
    const width = Math.max(2, Math.ceil((box.width + 2 * reach) * AROUND_SCALE)) / AROUND_SCALE
    const tall = Math.max(2, Math.ceil((box.height + 2 * reach) * AROUND_SCALE)) / AROUND_SCALE
    const near = textureWindow({ x: -reach, y: -reach, width, height: tall }, content, content)
    const around = near === null ? undefined : { ...near, width, height: tall }
    return { back: whole, around, front: { source: this.front, region: whole }, look }
  }
}
