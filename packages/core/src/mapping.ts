/**
 * Where a backdrop's pixels are on the page: which part of the image, video or canvas sits behind
 * a glass. Everything here works in page coordinates (CSS pixels, as getBoundingClientRect gives).
 */

export type Box = { x: number; y: number; width: number; height: number }
export type Size = { width: number; height: number }

/**
 * The rectangle a backdrop's content is drawn in, given its content box, its natural size and its
 * computed `object-fit` and `object-position`. It can be larger than the box (`cover`, `none`),
 * in which case the box crops it.
 */
export function contentRect(box: Box, natural: Size, fit: string, position: string): Box {
  if (natural.width <= 0 || natural.height <= 0) return box
  const size = fittedSize(box, natural, fit)
  const [x, y] = parsePosition(position, box.width - size.width, box.height - size.height)
  return { x: box.x + x, y: box.y + y, width: size.width, height: size.height }
}

function fittedSize(box: Size, natural: Size, fit: string): Size {
  const contain = Math.min(box.width / natural.width, box.height / natural.height)
  const cover = Math.max(box.width / natural.width, box.height / natural.height)
  const scale = (s: number): Size => ({ width: natural.width * s, height: natural.height * s })
  if (fit === 'contain') return scale(contain)
  if (fit === 'cover') return scale(cover)
  if (fit === 'none') return natural
  if (fit === 'scale-down') return scale(Math.min(1, contain))
  return { width: box.width, height: box.height }
}

/**
 * A computed `object-position` as an offset from the box's top left corner, given the free space
 * along each axis (negative when the content is larger than the box). Takes the two-value forms
 * browsers compute: lengths in px, percentages and the keywords.
 */
export function parsePosition(value: string, freeX: number, freeY: number): [number, number] {
  const [first = '50%', second = '50%'] = value.trim().split(/\s+/u)
  return [offset(first, freeX, 'left', 'right'), offset(second, freeY, 'top', 'bottom')]
}

function offset(token: string, free: number, start: string, end: string): number {
  if (token === start) return 0
  if (token === end) return free
  if (token === 'center') return free / 2
  if (token.endsWith('%')) return (free * Number(token.slice(0, -1))) / 100
  const length = Number(token.replace(/px$/u, ''))
  return Number.isFinite(length) ? length : free / 2
}

/**
 * The part of the content behind the glass, as texture coordinates (0 to 1 across the content):
 * where the glass's top left corner falls, and how much of the content one glass width and height
 * span. Coordinates outside 0 to 1 are glass beyond the backdrop's edge.
 */
export function textureWindow(glass: Box, content: Box): Box {
  return {
    x: (glass.x - content.x) / content.width,
    y: (glass.y - content.y) / content.height,
    width: glass.width / content.width,
    height: glass.height / content.height,
  }
}
