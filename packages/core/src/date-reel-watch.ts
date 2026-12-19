/**
 * What a date reel watches on the page: whether it is seen (the way in), reduced motion, and the
 * page's language.
 */

import type { ReelHost } from './date-reel-gestures.ts'
import { DATE_REEL, introFrom } from './date-reel-model.ts'
import { drawView } from './date-reel-view.ts'

/** The reels turn in, each from a few rows back, one after another, fading in. */
function playIntro(host: ReelHost): void {
  const { duration, ease, turn } = DATE_REEL.reveal
  let order = 0
  for (const view of host.views.values()) {
    const { reel } = view
    reel.pos = introFrom(reel, order)
    Object.assign(reel, { motion: 'glide', rate: DATE_REEL.friction, commit: false })
    reel.wait = order * DATE_REEL.stagger + turn
    for (const part of view.el.querySelectorAll<HTMLElement>(
      '[data-glass-date-reel-drum], [data-glass-date-reel-lens]',
    )) {
      part.style.transition = `opacity ${duration}s ${ease} ${order * DATE_REEL.stagger}s`
    }
    drawView(view)
    order++
  }
  delete host.element.dataset['intro']
  host.wake()
}

/** The way in: the first time half of the picker is on screen. Returns what stops watching. */
export function watchIntro(host: ReelHost): () => void {
  const { win, element } = host
  if (host.options.intro === false || host.reduced) return () => {}
  element.dataset['intro'] = ''
  const io = new win.IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return
      io.disconnect()
      playIntro(host)
    },
    { threshold: 0.5 },
  )
  io.observe(element)
  return () => {
    io.disconnect()
  }
}

/** Reduced motion is read now and followed. */
export function watchMotion(host: ReelHost, signal: AbortSignal): void {
  const media = host.win.matchMedia('(prefers-reduced-motion: reduce)')
  host.reduced = media.matches
  media.addEventListener(
    'change',
    () => {
      host.reduced = media.matches
    },
    { signal },
  )
}

/** The page's language (`<html lang>`), which the picker follows without a `locale` of its own. */
export function pageLanguage(doc: Document): string {
  const { lang } = doc.documentElement
  return lang === '' ? (doc.defaultView?.navigator.language ?? 'en-US') : lang
}

/** Calls `rebuild` when the page's language changes. Returns what stops watching. */
export function watchLanguage(host: ReelHost, rebuild: () => void): () => void {
  const watch = new host.win.MutationObserver(rebuild)
  watch.observe(host.element.ownerDocument.documentElement, { attributes: true, attributeFilter: ['lang'] })
  return () => {
    watch.disconnect()
  }
}
