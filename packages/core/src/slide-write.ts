/*!
 * The look of Liquid Glass UI's GlassSlideToConfirm (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-slide-to-confirm.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * switch-shader.ts.
 */

/** Writes a frame (slide-shape.ts) into the parts of a slide to confirm (slide-options.ts), touching only what changed. */

import { lerp } from './motion.ts'
import type { Frame } from './slide-shape.ts'
import { markPath, type Parts } from './slide-options.ts'

/** The track's and the fill's shape at rest: their boxes are 8 px taller on both sides, to leave the swell room. */
const REST = 'inset(8px 0 round 999px)'
/** A custom icon and the check swap in place: one shrinks to this scale, blurs by this many px and fades. */
const SWAP_SCALE = 0.25
const SWAP_BLUR = 4

const tidy = (v: number, n = 3): string => String(+v.toFixed(n))

export class SlideWriter {
  readonly #root: HTMLElement
  readonly #parts: Parts
  #veil = ''
  #shaped = false
  #bulged = false
  #marks = ''
  #value = ''
  /** Whether the label is faded out (its shimmer stops with it). */
  faded = false

  constructor(root: HTMLElement, parts: Parts) {
    this.#root = root
    this.#parts = parts
  }

  /** The fill's visibility and outline. */
  #writeFill(f: Frame, root: Parts): void {
    const { fill } = root
    fill.style.translate = `${f.fillAt.toFixed(2)}px`
    fill.style.width = `${f.fillWidth.toFixed(2)}px`
    if (f.fillPath !== null) {
      fill.style.clipPath = f.fillPath
      this.#shaped = true
    } else if (this.#shaped) {
      fill.style.clipPath = REST
      this.#shaped = false
    }
    const veil = f.veil < 0.01 ? 'hidden' : f.veil > 0.99 ? '' : tidy(f.veil)
    if (veil === this.#veil) return
    this.#veil = veil
    fill.style.visibility = veil === 'hidden' ? 'hidden' : ''
    fill.style.opacity = veil === 'hidden' ? '' : veil
  }

  /** The track's outline, and the label, its copy and the status. */
  #writeTrack(f: Frame, root: Parts): void {
    root.track.style.left = `${f.trackLeft.toFixed(2)}px`
    root.track.style.right = `${f.trackRight.toFixed(2)}px`
    if (f.bedPath !== null) {
      root.bed.style.clipPath = f.bedPath
      this.#bulged = true
    } else if (this.#bulged) {
      root.bed.style.clipPath = REST
      this.#bulged = false
    }
    const fade = tidy(f.fade)
    root.label.style.setProperty('--glass-slide-shift', `${f.labelShift.toFixed(2)}px`)
    root.label.style.opacity = fade
    this.faded = +fade < 0.01
    // The copy on the fill stays exactly over the label, wherever the fill starts.
    root.copy.style.translate = `${f.copyShift.toFixed(2)}px`
    root.copy.style.opacity = fade
    root.status.style.opacity = tidy(f.status)
  }

  /** The marks: the spinner, the disc dissolving into the fill's colour, chevron to check. `lensOn`: the glass draws the disc. */
  #writeMarks(f: Frame, root: Parts, lensOn: boolean): void {
    const s = +f.spin.toFixed(3)
    const u = +f.dissolve.toFixed(3)
    const k = +f.morph.toFixed(3)
    // How far the check has taken the icon's place.
    const v = +f.swap.toFixed(3)
    const next = `${s} ${u} ${k} ${v} ${lensOn}`
    if (next === this.#marks) return
    this.#marks = next
    // Without the glass the success colour comes in a little ahead of the disc's fading, and leaves a
    // little after it. With the glass, the glass itself takes the fill's colour.
    root.done.style.opacity = lensOn ? '0' : tidy(Math.sqrt(u))
    // The grey track gives way under it, so no grey rim shows around the disc.
    root.bed.style.opacity = u > 0 ? tidy(1 - u) : ''
    root.disc.style.opacity = u > 0 && !lensOn ? tidy(1 - u) : ''
    root.mark.style.opacity = tidy((1 - s) * (1 - v))
    root.spinner.style.opacity = String(s)
    // Unseen it stands still: glass.css turns `[data-glass-spin]` without end, whatever its opacity.
    root.spin.toggleAttribute('data-glass-spin', s > 0)
    root.check.style.opacity = tidy((1 - s) * v)
    if (root.ink !== null) {
      const d = markPath(k)
      root.ink.setAttribute('d', d)
      root.checkPath.setAttribute('d', d)
      return
    }
    // A custom icon and the check swap in place: one shrinks, blurs and fades as the other comes in.
    const leave = v > 0 && v < 1
    root.glyph.style.scale = leave ? tidy(lerp(1, SWAP_SCALE, v)) : ''
    root.glyph.style.filter = leave ? `blur(${tidy(SWAP_BLUR * v, 2)}px)` : ''
    root.check.style.scale = leave ? tidy(lerp(SWAP_SCALE, 1, v)) : ''
    root.check.style.filter = leave ? `blur(${tidy(SWAP_BLUR * (1 - v), 2)}px)` : ''
  }

  /** Writes `f`: the thumb, the track, the fill, both labels, the marks, and the slider's value (on the element too). */
  write(f: Frame, lensOn: boolean): void {
    const root = this.#parts
    const [sx, sy] = f.stretch
    root.disc.style.scale =
      Math.abs(sx - 1) > 0.004 || Math.abs(sy - 1) > 0.004 ? `${sx.toFixed(3)} ${sy.toFixed(3)}` : ''
    root.thumb.style.translate = `${f.shown.toFixed(2)}px`
    this.#writeFill(f, root)
    this.#writeTrack(f, root)
    this.#writeMarks(f, root, lensOn)
    const now = String(Math.round(f.progress * 100))
    if (now === this.#value) return
    root.input.value = this.#value = now
    // How far along it is, in per cent, for what follows it (page-effects' pullPage).
    this.#root.dataset['glassValue'] = now
  }
}
