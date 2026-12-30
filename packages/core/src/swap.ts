/*!
 * What a glass button says, changing, watched: after Liquid Glass UI's GlassSwap (github.com/bilalgursen/liquid-glass,
 * ce60ac1: glass-layer.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 * The motion is swap-letters.ts's.
 */

import { HOST, playLetters, playRise } from './swap-letters.ts'

export type GlassSwap = {
  /** Stops watching; a motion under way ends. Safe to call twice. */
  destroy(): void
}

/** What a watched element shows changes in: text, elements that come and go, and what a drawing is given. */
const WATCHED: MutationObserverInit = {
  childList: true,
  characterData: true,
  characterDataOldValue: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['d', 'href', 'src'],
}
/** Not a change of what is said: the glass's canvas, our letters, the wrappers a browser's translation puts in. */
const FOREIGN = `canvas, font, ${HOST}`
/** What has a motion of its own for its text, and what only stands in a group's item: its menu. */
const OWN = '[data-glass-badge], [data-glass-counter], [data-glass-menu]'

type Change = { texts: Text[]; pieces: Set<Element> }

const isElement = (node: Node): node is Element => node.nodeType === 1
const isText = (node: Node): node is Text => node.nodeType === 3

/** What has become something else, by these records: what is there now and was not, and does not look like what went. */
function changeOf(records: readonly MutationRecord[]): Change {
  const added = new Set<Node>()
  const removed: Node[] = []
  const was = new Map<Node, string | null>()
  const drawn = new Set<Element>()
  for (const { type, target, oldValue, addedNodes, removedNodes } of records) {
    if (type === 'characterData') {
      if (!was.has(target)) was.set(target, oldValue)
    } else if (type === 'attributes') {
      const drawing = isElement(target) ? target.closest('svg, img') : null
      if (drawing !== null) drawn.add(drawing)
    } else {
      for (const node of addedNodes) added.add(node)
      removed.push(...removedNodes)
    }
  }
  const inside = (node: Node): boolean => {
    for (let up = node.parentNode; up !== null; up = up.parentNode) if (added.has(up)) return true
    return false
  }
  const fresh = (node: Node): boolean => !inside(node) && !removed.some((old) => old !== node && old.isEqualNode(node))
  const texts = [...was].flatMap(([node, before]) =>
    isText(node) && !added.has(node) && node.data !== before && !inside(node) ? [node] : [],
  )
  for (const node of added) {
    if (!fresh(node)) continue
    if (isText(node)) texts.push(node)
    // (A line of a drawing that is another now: the drawing is what rises.)
    else if (isElement(node)) drawn.add(node.closest('svg') ?? node)
  }
  return { texts, pieces: new Set([...drawn].filter((node) => !inside(node))) }
}

class SwapView implements GlassSwap {
  readonly #element: HTMLElement
  readonly #within: string | undefined
  readonly #watch: MutationObserver
  readonly #playing = new Map<Text, () => void>()
  /** Who holds it: a label of yours that is a glass button too is watched once. */
  held = 0

  constructor(element: HTMLElement, within: string | undefined) {
    this.#element = element
    this.#within = within
    this.#watch = new MutationObserver(this.#changed)
    this.#watch.observe(element, WATCHED)
  }

  destroy(): void {
    this.held = Math.max(0, this.held - 1)
    // (Later in this task: a framework that makes the glass again for a new option has changed the label with it, and that change is still to be seen.)
    queueMicrotask(() => {
      if (this.held > 0 || views.get(this.#element) !== this) return
      views.delete(this.#element)
      this.#watch.disconnect()
      for (const stop of this.#playing.values()) stop()
      this.#playing.clear()
    })
  }

  readonly #changed = (records: MutationRecord[]): void => {
    const { texts, pieces } = changeOf(records)
    for (const [text, stop] of this.#playing) {
      if (texts.includes(text) || !this.#element.contains(text)) {
        stop()
        this.#playing.delete(text)
      }
    }
    for (const text of texts) {
      if (!this.#ours(text.parentElement)) continue
      const stop = playLetters(text)
      if (stop !== null) this.#playing.set(text, stop)
    }
    for (const piece of pieces) if (!piece.matches(FOREIGN) && this.#ours(piece.parentElement)) playRise(piece)
  }

  /** Whether what changed in `parent` is this one's to play: in no other that is watched, and in an item where it has items. */
  #ours(parent: Element | null): boolean {
    const root = this.#element
    if (parent === null || !root.contains(parent) || parent.closest(`font, ${OWN}`) !== null) return false
    for (let up: Element | null = parent; up !== null && up !== root; up = up.parentElement) {
      if (views.has(up)) return false
    }
    if (this.#within === undefined) return true
    const item = parent.closest(this.#within)
    return item !== null && root.contains(item)
  }
}

const views = new WeakMap<Element, SwapView>()

/** `createSwap` for an element whose changes play in its items alone (`within`, a selector). */
export function watchSwap(element: HTMLElement, within?: string): GlassSwap {
  const view = views.get(element) ?? new SwapView(element, within)
  views.set(element, view)
  view.held++
  let done = false
  return {
    destroy() {
      if (!done) view.destroy()
      done = true
    },
  }
}

/**
 * Has what `element` says change as it does in every glass button, for a label of your own inside glass: when it
 * becomes something else, plain text comes in letter by letter, each letter out of a blur and the dark, and anything
 * else (an icon) rises in as one piece out of a soft blur. Write the label as you always do: it is watched, and what
 * you wrote is what is there. Nothing plays for what is there when it is made, nor under reduced motion. Glass
 * buttons and the items of a button group do this by themselves. The nearest `data-glass-tempo`, else the page's
 * tempo, sets the pace.
 */
export const createSwap = (element: HTMLElement): GlassSwap => watchSwap(element)
