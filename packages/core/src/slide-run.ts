/*!
 * The behaviour of Liquid Glass UI's GlassSlideToConfirm (github.com/bilalgursen/liquid-glass,
 * ce60ac1: glass-slide-to-confirm.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full
 * notice in switch-shader.ts.
 */

/** What a slide to confirm does once its thumb is at the end: the action runs, and the state, the labels and the track follow it. */

import type { Slide, SlideState } from './slide-motion.ts'
import { DEFAULTS, showStatus, statusOf, type GlassSlideToConfirmOptions, type Parts } from './slide-options.ts'

/** What the run reads and calls on the slide. */
export type RunHost = {
  element: HTMLElement
  parts(): Parts
  slide: Slide
  options(): GlassSlideToConfirmOptions
  /** The gesture lets go of the thumb. */
  release(): void
  /** The next frame is due. */
  request(): void
  /** The label is written again (it changed with the state). */
  repaint(): void
}

export class Run {
  state: SlideState = 'idle'
  failed = false
  readonly #host: RunHost
  #touched = false
  #alive = true
  #status = ''
  #after: ReturnType<typeof setTimeout> | undefined

  constructor(host: RunHost) {
    this.#host = host
  }

  stop(): void {
    this.#alive = false
    clearTimeout(this.#after)
  }

  /** The thumb reached the end: `onConfirm` runs, and the state follows it. */
  async start(): Promise<void> {
    this.#touched = true
    this.set('pending', false)
    const options = this.#host.options()
    try {
      await options.onConfirm()
      if (this.#alive) this.set('success', false)
    } catch (error) {
      if (this.#alive) this.toIdle(true)
      options.onConfirmError?.(error)
    }
  }

  /** The track opens first; the thumb waits at the end and then goes home as it is. */
  toIdle(failed: boolean): void {
    this.set('idle', failed)
    const s = this.#host.slide
    if (s.locked) {
      s.arrived = false
      s.reopening = true
      this.#host.release()
    }
    this.#host.request()
  }

  set(state: SlideState, failed: boolean): void {
    const host = this.#host
    const options = host.options()
    this.state = state
    const changed = failed !== this.failed
    this.failed = failed
    const { dataset } = host.element
    const parts = host.parts()
    const { input } = parts
    dataset['state'] = state
    if (failed) dataset['failed'] = ''
    else delete dataset['failed']
    input.setAttribute('aria-busy', String(state === 'pending'))
    const text = statusOf(state, options)
    // The last status stays written while the track opens again, so it leaves with the track's edge.
    if (text !== '' && text !== this.#status) {
      this.#status = text
      showStatus(parts, text, this.#touched)
    }
    parts.live.textContent = text === '' && failed ? (options.errorLabel ?? '') : text
    if (changed) host.repaint()
    this.#reset(state, options)
    host.request()
  }

  /** A success opens the track again after `resetAfter` ms, if it is asked to. */
  #reset(state: SlideState, options: GlassSlideToConfirmOptions): void {
    clearTimeout(this.#after)
    const ms = options.resetAfter ?? DEFAULTS.resetAfter
    if (state !== 'success' || ms <= 0) return
    this.#after = setTimeout(() => {
      if (this.#alive) this.toIdle(false)
    }, ms)
  }
}
