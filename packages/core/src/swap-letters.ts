/*!
 * What a glass button says, changing: the look, the times and the curves of Liquid Glass UI's GlassSwap
 * (github.com/bilalgursen/liquid-glass, ce60ac1: glass-layer.tsx). MIT License, Copyright (c) 2026 Bilal
 * Abdullah Gürşen; full notice in glass-shader.ts. How it is done is our own.
 *
 * The app's text node is never touched: its framework goes on writing it, and a screen reader, a selection and a
 * translation have the one text that is there. The letters are drawn over it by an element of ours
 * (`<glass-letters>`, with a shadow tree: none of it is the page's text, and no style of the page reaches in),
 * while a custom highlight leaves the text itself unpainted (`::highlight(glass-swap)` in glass.css). Both go with
 * the motion. WebKit paints no highlight on a text right in a button or another flex box: there the element the
 * text is alone in goes unpainted, by our element being in it.
 */

import { glassTempo, type GlassTempo } from './tempo.ts'

type Timing = { duration: number; easing: string }

const QUICK: Timing = { duration: 250, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
/** A letter comes out of a blur and the dark (STYLE), GAP ms after the one before it. */
const LETTER: Record<GlassTempo, Timing> = { default: { duration: 400, easing: 'ease-out' }, quick: QUICK }
const GAP = 10
/** Anything that is not text rises as one piece. */
const RISE: Record<GlassTempo, Timing> = {
  default: { duration: 380, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
  quick: QUICK,
}
const RISE_FROM: Keyframe[] = [{ opacity: 0, filter: 'blur(3px)', translate: '0 4px' }]

/** The custom highlight that leaves a text unpainted while its letters come in. */
const HIGHLIGHT = 'glass-swap'
export const HOST = 'glass-letters'
/** (Important: it wins over whatever a page says of everything in its buttons. A letter that has a transform is moved to its place without another layout.) */
const STYLE = `
:host { -webkit-text-fill-color: currentcolor !important; position: absolute !important; top: 0 !important; left: 0 !important; width: 1px !important; height: 1px !important; margin: 0 !important; padding: 0 !important; border: 0 !important; pointer-events: none !important }
span { position: absolute; top: 0; left: 0; transform: translate(0); white-space: pre; text-indent: 0; animation: letter var(--glass-letter) both }
@keyframes letter { from { opacity: 0; filter: blur(10px) brightness(0) } }`

/** Scripts whose letters join: cut apart, each would take another shape. */
const JOINED =
  /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Mongolian}\p{Script=Nko}\p{Script=Mandaic}\p{Script=Adlam}\p{Script=Hanifi_Rohingya}\p{Script=Phags_Pa}]/u

/** A part of a text, and where in the text it begins. */
export type SwapPiece = { text: string; at: number }

let segmenter: Intl.Segmenter | undefined

/** What a text comes in by: its letters as a reader sees them (an emoji or a letter with its marks is one), its words where letters join. */
export function piecesOf(text: string): SwapPiece[] {
  // (Kept: making one takes longer than the rest of a change.)
  segmenter ??= new Intl.Segmenter()
  const letters = segmenter
  return Array.from(text.matchAll(/\S+/gu), ({ 0: word, index }) =>
    JOINED.test(word)
      ? [{ text: word, at: index }]
      : Array.from(letters.segment(word), ({ segment, index: at }) => ({ text: segment, at: index + at })),
  ).flat()
}

const still = (win: Window): boolean => win.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The tempo the nearest `data-glass-tempo` says, else the page's. */
function tempoAt(element: Element): GlassTempo {
  const said = element.closest<HTMLElement>('[data-glass-tempo]')?.dataset['glassTempo']
  return said === 'quick' || said === 'default' ? said : glassTempo()
}

const sheets = new WeakMap<Document, CSSStyleSheet>()

function sheetOf(doc: Document, win: Window & typeof globalThis): CSSStyleSheet {
  let sheet = sheets.get(doc)
  if (sheet === undefined) {
    sheet = new win.CSSStyleSheet()
    sheet.replaceSync(STYLE)
    sheets.set(doc, sheet)
  }
  return sheet
}

/** An element of ours at the end of `parent`, with these letters in its shadow tree. */
function lettersIn(
  parent: Element,
  win: Window & typeof globalThis,
  pieces: readonly SwapPiece[],
): { host: HTMLElement; letters: HTMLElement[] } {
  const doc = parent.ownerDocument
  const host = doc.createElement(HOST)
  host.setAttribute('aria-hidden', 'true')
  const root = host.attachShadow({ mode: 'open' })
  root.adoptedStyleSheets = [sheetOf(doc, win)]
  const letters = pieces.map((piece) => {
    const letter = doc.createElement('span')
    letter.textContent = piece.text
    return letter
  })
  root.append(...letters)
  parent.append(host)
  return { host, letters }
}

/**
 * Puts each letter over its place in the text; false where the text is not on the screen. This is the one reading of
 * the layout: the browser lays the new text out for this frame anyway, and what is written after it moves nothing.
 */
function place(text: Text, pieces: readonly SwapPiece[], letters: readonly HTMLElement[], at: DOMRect): boolean {
  const range = text.ownerDocument.createRange()
  const [first] = letters
  if (first === undefined || at.width === 0) return false
  range.selectNodeContents(first)
  const lead = range.getBoundingClientRect().top
  const boxes = pieces.map((piece) => {
    range.setStart(text, piece.at)
    range.setEnd(text, piece.at + piece.text.length)
    return range.getBoundingClientRect()
  })
  for (const [i, { left, top }] of boxes.entries()) {
    // (The host is 1 px wide: what it measures is the scale of a button that is pressed or swollen.)
    letters[i]?.style.setProperty(
      'transform',
      `translate(${(left - at.left) / at.width}px, ${(top - lead) / at.width}px)`,
    )
    letters[i]?.style.setProperty('animation-delay', `${(pieces[i]?.at ?? 0) * GAP}ms`)
  }
  return boxes.some((box) => box.width > 0)
}

/** Whether a custom highlight can leave any text unpainted: a browser that has them, and not WebKit (as tier.ts asks). */
const highlights = ({ CSS: css }: Window & typeof globalThis): boolean =>
  'highlights' in css && (!css.supports('-webkit-backdrop-filter', 'none') || css.supports('-moz-appearance', 'none'))

/** Leaves a text unpainted while `host` has its letters. Returns what paints it again. */
function hide(text: Text, host: HTMLElement, win: Window & typeof globalThis): () => void {
  if (!highlights(win)) {
    host.dataset['alone'] = ''
    return () => {}
  }
  const range = text.ownerDocument.createRange()
  range.selectNodeContents(text)
  const unpainted = win.CSS.highlights.get(HIGHLIGHT) ?? new win.Highlight()
  unpainted.add(range)
  win.CSS.highlights.set(HIGHLIGHT, unpainted)
  return () => {
    unpainted.delete(range)
  }
}

/**
 * Brings a text in letter by letter, from the frame it is next painted on: call it in the task that wrote the text.
 * Returns what ends the motion at once (it ends by itself too), or null where nothing plays: an empty or unseen
 * text, reduced motion, a text that shares its element with other text where no highlight can tell them apart.
 */
export function playLetters(text: Text, tempo?: GlassTempo): (() => void) | null {
  const parent = text.parentElement
  const doc = text.ownerDocument
  const win = doc.defaultView
  if (parent === null || win === null || still(win)) return null
  const pieces = piecesOf(text.data)
  if (pieces.length === 0 || !(highlights(win) || parent.textContent === text.data)) return null
  const { host, letters } = lettersIn(parent, win, pieces)
  if (!place(text, pieces, letters, host.getBoundingClientRect())) {
    host.remove()
    return null
  }
  const { duration, easing } = LETTER[tempo ?? tempoAt(parent)]
  host.style.setProperty('--glass-letter', `${duration}ms ${easing}`)

  const show = hide(text, host, win)
  const last = letters.at(-1)
  const stop = (): void => {
    win.clearTimeout(late)
    host.remove()
    show()
  }
  last?.addEventListener('animationend', stop)
  // (A button that is hidden meanwhile has no animation that ends, and WebKit does not say that it was cancelled.)
  const late = win.setTimeout(
    () => {
      if (last?.getAnimations().length === 0) stop()
    },
    duration + text.data.length * GAP + 100,
  )
  return stop
}

/** Has an element (an icon) rise in as one piece out of a soft blur. Nothing under reduced motion. */
export function playRise(element: Element, tempo?: GlassTempo): void {
  const win = element.ownerDocument.defaultView
  if (win === null || still(win)) return
  element.animate(RISE_FROM, RISE[tempo ?? tempoAt(element)])
}
