/**
 * The css tier's pill on its way to the chosen tab: the flat highlight (glass.css), on the spring the lens
 * slides on (tabs-lens.ts), as a Web Animation of the chosen tab's `::before`. The browser runs it: no
 * script of ours does anything per frame.
 */

import { LensState, type Box } from './tabs-lens.ts'

/** The spring is written out at this step (s); between two of them the browser goes in a straight line. */
const STEP = 1 / 60

/** A tab's box in the tab list `root`, null where there is none to see. */
function boxOf(root: HTMLElement, tab: HTMLElement | undefined): Box | null {
  if (tab === undefined) return null
  const a = root.getBoundingClientRect()
  const { left, top, width: w, height: h } = tab.getBoundingClientRect()
  return w < 2 || h < 2 ? null : { x: left - a.left + w / 2, y: top - a.top + h / 2, w, h, r: null }
}

/** The way from `start` to rest on `to`: a keyframe for each step, from the corner of `to`. */
export function wayTo(start: LensState, to: Box): { transform: string; width: string; height: string }[] {
  const state = Object.assign(new LensState(), structuredClone(start))
  const frames = []
  let moving = true
  while (moving) {
    const { x, y, w, h } = state
    const left = x.x - w.x / 2 - (to.x - to.w / 2)
    const top = y.x - h.x / 2 - (to.y - to.h / 2)
    frames.push({ transform: `translate(${left}px, ${top}px)`, width: `${w.x}px`, height: `${h.x}px` })
    moving = state.slide(to, false, STEP)
  }
  frames.push({ transform: 'translate(0px, 0px)', width: `${to.w}px`, height: `${to.h}px` })
  return frames
}

export class Pill {
  readonly #root: HTMLElement
  #run: { animation: Animation; start: LensState; to: Box } | null = null

  /** The last input was a key: the pill is there at once then, as the lens is. */
  #keyed = false

  constructor(root: HTMLElement) {
    this.#root = root
    root.addEventListener('keydown', this.#heard)
    root.addEventListener('pointerdown', this.#heard)
  }

  readonly #heard = (event: Event): void => {
    this.#keyed = event.type === 'keydown'
  }

  destroy(): void {
    this.stop()
    this.#root.removeEventListener('keydown', this.#heard)
    this.#root.removeEventListener('pointerdown', this.#heard)
  }

  /** The selection goes from the tab `old` to `tab`: the pill slides there, or is there at once where it cannot. */
  select(old: HTMLElement | undefined, tab: HTMLElement | undefined): void {
    if (old === tab) return
    const [from, to] = [boxOf(this.#root, old), boxOf(this.#root, tab)]
    const still = this.#keyed || matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still || tab === undefined || from === null || to === null) this.stop()
    else this.#slide(from, tab, to)
  }

  /** From where the pill is, and as fast as it goes, if it is still on its way. */
  #slide(from: Box, tab: HTMLElement, to: Box): void {
    const start = this.#run?.start ?? new LensState()
    if (this.#run === null) start.place(from)
    else start.slide(this.#run.to, false, Number(this.#run.animation.currentTime ?? 0) / 1000)
    this.stop()
    const frames = wayTo(start, to)
    const duration = (frames.length - 1) * STEP * 1000
    // (First: until glass.css has made the ::before of it there is nothing to animate.)
    this.#root.dataset['glassSliding'] = ''
    const animation = tab.animate(frames, { duration, pseudoElement: '::before' })
    this.#run = { animation, start, to }
    animation.addEventListener('finish', () => {
      if (this.#run?.animation === animation) this.stop()
    })
  }

  /** The pill is on its tab, at once. */
  stop(): void {
    this.#run?.animation.cancel()
    this.#run = null
    delete this.#root.dataset['glassSliding']
  }
}
