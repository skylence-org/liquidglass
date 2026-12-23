/**
 * Glass that CSS moves. A glass over a backdrop shows the part of it that lies behind the glass, so while a transition or
 * an animation moves the glass, or something it stands in, it has to be measured on every frame and drawn where it is.
 *
 * A document's glass is followed together. A transition or an animation that begins on a glass, or on something around
 * one, is looked at once: does it change anything that can move a box? If so, the glass in it is measured at the start of
 * every frame (frames.ts, `follow`) and told when its box is not where it was, in time to be drawn on that same frame.
 * What still runs is asked of the element itself on each frame, not counted from the events: an element that is taken
 * off the page, or is no longer displayed, has no animations, and nobody hears of its end.
 *
 * An endless animation (a glass that floats, cards on a belt) is followed for as long as it runs, since its glass would
 * be wrong for as long. One that has moved no glass for a whole turn is let go: its next turn is the same. A paused one
 * asks for no frame; what may set it going again is heard instead.
 */

import { listen } from './canvas.ts'
import { loopOf, type FrameLoop } from './frames.ts'

/** Told that CSS has moved the glass, with the elements whose transitions and animations did. */
type Moved = (movers: readonly Element[]) => void

type Followed = { element: HTMLElement; moved: Moved; box: DOMRect | null }

/** Something CSS moves: since when none of its glass has moved, and what stops hearing that it goes on (while paused). */
type Mover = { since: number; unpause: (() => void) | null }

/** What cannot move a box, as CSS (`box-shadow`) or as a keyframe (`boxShadow`) names it. Any other property is measured. */
const STILL =
  /color$|opacity$|shadow$|filter$|radius$|^(?:visibility|display|overlay|cursor|z-?index|background|outline|mask|clip|fill|stroke|text-?decoration)/iu
/** What a keyframe holds beside its properties. */
const TIMING = new Set(['offset', 'computedOffset', 'easing', 'composite'])

/** Whether each animation changes something that can move a box: its keyframes are read once. */
const moving = new WeakMap<Animation, boolean>()

function moves(animation: Animation): boolean {
  let known = moving.get(animation)
  if (known === undefined) {
    const { effect } = animation
    const frames = effect instanceof KeyframeEffect ? effect.getKeyframes() : []
    known = frames.some((frame) => Object.keys(frame).some((name) => !TIMING.has(name) && !STILL.test(name)))
    moving.set(animation, known)
  }
  return known
}

/** The element's own animations that can move it. (One on a scroll's timeline moves with the scroll, which is heard.) */
const movesOf = (element: Element, doc: Document): Animation[] =>
  element.getAnimations().filter((animation) => animation.timeline === doc.timeline && moves(animation))

/** How long an animation may move nothing before it is let go, in ms: a whole turn of an endless one, else for good. */
function patience(animation: Animation): number {
  const { delay = 0, duration = 0, endTime = 0 } = animation.effect?.getComputedTiming() ?? {}
  return Number(endTime) === Infinity ? delay + Number(duration) : Infinity
}

const BEGINS = ['transitionrun', 'animationstart']
const ENDS = ['transitionend', 'transitioncancel', 'animationend', 'animationcancel']
/** What may set a paused animation going again without a change to an element: a hover or a focus. */
const RESUMES = ['pointerover', 'pointerout', 'focusin', 'focusout']

class CssMotion {
  readonly #doc: Document
  readonly #win: Window
  readonly #loop: FrameLoop
  readonly #glass = new Set<Followed>()
  readonly #movers = new Map<Element, Mover>()
  #offs: (() => void)[] = []

  constructor(doc: Document, win: Window) {
    this.#doc = doc
    this.#win = win
    this.#loop = loopOf(win)
  }

  add(element: HTMLElement, moved: Moved): () => void {
    const glass = { element, moved, box: null }
    if (this.#glass.size === 0) {
      const passive = { passive: true }
      this.#offs = [...BEGINS, ...ENDS].map((type) => listen(this.#doc, type, this.#hear, passive))
    }
    this.#glass.add(glass)
    return () => {
      this.#glass.delete(glass)
      if (this.#glass.size > 0) return
      for (const off of this.#offs) off()
      this.#loop.unfollow(this.#check)
      for (const mover of this.#movers.keys()) this.#drop(mover)
    }
  }

  readonly #hear = (event: Event): void => {
    const { target, type } = event
    const { pseudoElement, propertyName } = event as Partial<TransitionEvent>
    if (!(target instanceof Element) || pseudoElement !== '') return
    if (propertyName !== undefined && STILL.test(propertyName)) return
    if (![...this.#glass].some((glass) => target.contains(glass.element))) return
    if (type === 'animationstart' && movesOf(target, this.#doc).length === 0) return
    // (At an end too, heard or not from its beginning: the glass is measured once more where it came to rest.)
    this.#follow(target)
  }

  #follow(element: Element): void {
    this.#movers.get(element)?.unpause?.()
    this.#movers.set(element, { since: this.#win.performance.now(), unpause: null })
    this.#loop.follow(this.#check)
  }

  #drop(element: Element): void {
    this.#movers.get(element)?.unpause?.()
    this.#movers.delete(element)
  }

  /** A frame: the glass in what moves is measured, and told if it has moved. True asks for the next frame. */
  readonly #check = (): boolean => {
    const now = this.#win.performance.now()
    const movers = [...this.#movers].filter(([, { unpause }]) => unpause === null)
    const told: [Followed, Element[]][] = []
    for (const glass of this.#glass) {
      const over = movers.filter(([element]) => element.contains(glass.element))
      if (over.length === 0) continue
      const box = glass.element.getBoundingClientRect()
      const last = glass.box
      glass.box = box
      if (last !== null && same(last, box)) continue
      for (const [, mover] of over) mover.since = now
      told.push([glass, over.map(([element]) => element)])
    }
    let on = false
    for (const [element, { since }] of movers) {
      const all = movesOf(element, this.#doc)
      if (all.some((a) => a.playState === 'running' && now - since <= patience(a))) on = true
      else if (all.some((a) => a.playState === 'paused')) this.#pause(element)
      else this.#drop(element)
    }
    // (Told last: what is told may write to the page, and none of the above would be cheap to read after that.)
    for (const [glass, over] of told) glass.moved(over)
    return on
  }

  /** The element's animation is paused: it is looked at again when a style it may hang on can have changed. */
  #pause(element: Element): void {
    const again = (): void => {
      this.#follow(element)
    }
    const restyled = new MutationObserver(() => {
      if (movesOf(element, this.#doc).some((a) => a.playState === 'running')) again()
    })
    for (let at: Element | null = element; at !== null; at = at.parentElement)
      restyled.observe(at, { attributes: true })
    const passive = { capture: true, passive: true }
    const offs = RESUMES.map((type) => listen(this.#doc, type, again, passive))
    this.#movers.set(element, {
      since: 0,
      unpause: () => {
        restyled.disconnect()
        for (const off of offs) off()
      },
    })
  }
}

const same = (a: DOMRect, b: DOMRect): boolean =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

const followed = new WeakMap<Document, CssMotion>()

/** Calls `moved` on every frame on which CSS has moved `element`, before that frame's glass is drawn. Returns what stops. */
export function followCss(element: HTMLElement, win: Window, moved: Moved): () => void {
  const doc = element.ownerDocument
  let motion = followed.get(doc)
  if (motion === undefined) followed.set(doc, (motion = new CssMotion(doc, win)))
  return motion.add(element, moved)
}
