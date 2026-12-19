/*!
 * The label's shimmer of Liquid Glass UI's GlassSlideToConfirm (github.com/bilalgursen/liquid-glass,
 * ce60ac1: glass-slide-to-confirm.tsx; motion-primitives' Text Shimmer at its defaults). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in switch-shader.ts.
 */

/**
 * The label is dim, and a band of light crosses it from left to right, again and again. The lit
 * label lies under a mask of the band's shape, and the mask and the label move against each other
 * by `reach` % of the label's width to either side: two transforms, which need no painting.
 */

import { SHIMMER, type Parts } from './slide-options.ts'

export class Shimmer {
  readonly #parts: () => Parts
  readonly #wanted: () => boolean
  #on = false
  #running: Animation[] = []

  /** `wanted`: the band should run now (it is on, in view, the label shows and motion is allowed). */
  constructor(parts: () => Parts, wanted: () => boolean) {
    this.#parts = parts
    this.#wanted = wanted
  }

  /** Whether the band runs now. */
  get running(): boolean {
    return this.#on
  }

  /** The band is looked at again: it starts, or stops, or is made again (the label's markup is new). */
  sync(force = false): void {
    const { band } = this.#parts()
    const lit = band?.firstElementChild
    const on = band !== null && band !== undefined && lit !== null && lit !== undefined && this.#wanted()
    if (on === this.#on && !force) return
    this.stop()
    this.#on = on
    if (!on) return
    // The band and the lit label under it move against each other: the label stays where it is.
    const to = `translateX(${SHIMMER.reach}%)`
    const from = `translateX(${-SHIMMER.reach}%)`
    const timing = { duration: SHIMMER.seconds * 1000, iterations: Infinity }
    this.#running = [band.animate({ transform: [from, to] }, timing), lit.animate({ transform: [to, from] }, timing)]
  }

  stop(): void {
    for (const one of this.#running) one.cancel()
    this.#running = []
    this.#on = false
  }
}
