/*!
 * The behaviour of Liquid Glass UI's GlassButtonGroup (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-button-group.tsx), which that file takes from UI SDK's toolbar. MIT License, Copyright (c)
 * 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts. The selection follows Zag.js's
 * toggle group (MIT) and the browser's own radio group.
 */

/**
 * An item that is an icon opens into its word under the pointer and with the keyboard's focus
 * (GlassReveal, with `keep`: the icon stays and the word comes in beside it). So do the buttons of a
 * toaster's header, where the word takes the icon's place. glass.css does the
 * opening (`[data-glass-reveal]`, its `[data-glass-word]` and the item's padding, over 320 ms); this
 * measures the word, so the width has a number to go to, and marks the item `data-glass-open` while
 * a pointer is on it. Focus needs no script: glass.css opens an item on :focus-visible.
 */

/** How long a word a finger brought stays after the finger has lifted (ms): long enough to be read. */
export const TOUCH_HOLD = 1200

const REVEAL = '[data-glass-reveal]'
const WORD = '[data-glass-word] > *'

const revealOf = (target: EventTarget | null): HTMLElement | null =>
  target instanceof Element ? target.closest<HTMLElement>(REVEAL) : null

const inside = (item: HTMLElement, other: EventTarget | null): boolean => other instanceof Node && item.contains(other)

/** The style's width of a word, in px, on its item as `--glass-word` (not the box on screen: a pressed button is scaled). */
function measure(word: Element): void {
  const item = word.closest<HTMLElement>(REVEAL)
  // (A CSS length, '12.5px': Number() of it is NaN.)
  // oxlint-disable-next-line unicorn/prefer-number-coercion
  const width = Number.parseFloat(getComputedStyle(word).width)
  if (item !== null && width > 0) item.style.setProperty('--glass-word', `${width}px`)
}

/** Keeps each reveal item's `--glass-word` up to date, as words come, go and change. */
function watchWords(root: HTMLElement): () => void {
  const win = root.ownerDocument.defaultView
  const sizes =
    win === null
      ? null
      : new win.ResizeObserver((entries) => {
          for (const entry of entries) measure(entry.target)
        })
  const scan = (): void => {
    sizes?.disconnect()
    for (const word of root.querySelectorAll(`${REVEAL} ${WORD}`)) {
      sizes?.observe(word)
      measure(word)
    }
  }
  scan()
  const watch = new MutationObserver(scan)
  watch.observe(root, { childList: true, subtree: true })
  return () => {
    watch.disconnect()
    sizes?.disconnect()
    for (const item of root.querySelectorAll<HTMLElement>(REVEAL)) item.style.removeProperty('--glass-word')
  }
}

/** Marks an item `data-glass-open` while a pointer is on it; a finger's word stays a moment after it lifts. */
function watchPointer(root: HTMLElement): () => void {
  const held = new Map<HTMLElement, number>()
  const open = (item: HTMLElement, on: boolean): void => {
    window.clearTimeout(held.get(item))
    held.delete(item)
    if (on) item.dataset['glassOpen'] = ''
    else delete item.dataset['glassOpen']
  }
  const over = (event: PointerEvent): void => {
    const item = revealOf(event.target)
    if (item !== null && !inside(item, event.relatedTarget)) open(item, true)
  }
  const out = (event: PointerEvent): void => {
    const item = revealOf(event.target)
    if (item === null || inside(item, event.relatedTarget)) return
    // (A finger leaves as it lifts: the word stays a moment.)
    if (event.pointerType === 'touch') {
      held.set(
        item,
        window.setTimeout(() => {
          open(item, false)
        }, TOUCH_HOLD),
      )
    } else open(item, false)
  }
  root.addEventListener('pointerover', over)
  root.addEventListener('pointerout', out)
  return () => {
    root.removeEventListener('pointerover', over)
    root.removeEventListener('pointerout', out)
    for (const item of held.keys()) open(item, false)
  }
}

/** Opens and closes the reveal items under `root`, and measures their words. */
export function watchReveal(root: HTMLElement): () => void {
  const offs = [watchWords(root), watchPointer(root)]
  return () => {
    for (const off of offs) off()
  }
}
