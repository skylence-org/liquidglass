/*!
 * Ported from Liquid Glass UI's GlassSlideToConfirm and engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What lies beneath a slide's thumb: its track, its label and its fill, painted by the page picture's
 * painter of elements (dom-snapshot.ts, the one the page effects use) into a canvas the glass shader
 * reads. The painter is a chunk of its own, loaded when the first thumb asks, so that a page without
 * a slide to confirm does not carry it: until it has loaded the thumb is the css tier's.
 */

type Paint = (typeof import('./page-picture/dom-snapshot.ts'))['drawDom']

let loading: Promise<Paint> | undefined

/** The painter, loaded once. */
export function loadPainter(): Promise<Paint> {
  loading ??= import('./page-picture/dom-snapshot.ts').then(
    (module) => module.drawDom,
    (error: unknown) => {
      // (Asked for again by the next slide: a chunk that failed to load may load later.)
      loading = undefined
      throw error
    },
  )
  return loading
}

export type PictureOptions = {
  /** Elements left out of the picture, with what they hold. */
  skip: (element: Element) => boolean
  /** An image or an SVG that was not ready has loaded: paint again. */
  stale: () => void
}

/** Paints `root` into `canvas` (device px, `dpr` per CSS px), `left` and `top` CSS px in from its corner. */
export function paintPicture(
  paint: Paint,
  canvas: HTMLCanvasElement,
  size: { width: number; height: number; dpr: number; left: number; top: number },
  root: HTMLElement,
  options: PictureOptions,
): boolean {
  const ctx = canvas.getContext('2d')
  if (ctx === null) return false
  if (canvas.width !== size.width || canvas.height !== size.height) {
    canvas.width = size.width
    canvas.height = size.height
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, size.width, size.height)
  ctx.setTransform(size.dpr, 0, 0, size.dpr, size.left * size.dpr, size.top * size.dpr)
  paint(ctx, root, { origin: root.getBoundingClientRect(), skip: options.skip, onStale: options.stale })
  return true
}
