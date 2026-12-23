/**
 * The displacement map behind the SVG tier: how far, and which way, each point of the glass reads
 * the page behind it. Inside a band along the rim (the bevel), points read from further inside the
 * glass, more strongly the closer they are to the edge, as the rounded edge of a lens bends light.
 * Everywhere else the glass reads straight through.
 */

/** The glass's shape: its size and corner radius, in CSS pixels, and its four corners where they differ (`cornersOf`). */
export type GlassShape = { width: number; height: number; radius: number; corners?: Corners | undefined }

/** Four radii: top left, top right, bottom right, bottom left. */
type Corners = readonly [number, number, number, number]

/**
 * A computed corner radius in CSS pixels. Handles the exponent form Chromium reports for huge radii
 * (Tailwind's `rounded-full` is `calc(infinity * 1px)`) and percentages, which are taken of the
 * shorter side. The shape clamps whatever comes out to half the shorter side.
 */
export function parseRadius(value: string, width: number, height: number): number {
  const number = Number(value.trim().replace(/(px|%)$/u, ''))
  if (!Number.isFinite(number) || number < 0) return 0
  return value.trim().endsWith('%') ? (number / 100) * Math.min(width, height) : number
}

/** The four corner radii as computed styles give them. */
type CornerStyle = Pick<
  CSSStyleDeclaration,
  'borderTopLeftRadius' | 'borderTopRightRadius' | 'borderBottomRightRadius' | 'borderBottomLeftRadius'
>

/**
 * The corner radius of glass this size (its top left, as every glass has one), and its four radii
 * in px (top left, top right, bottom right, bottom left) where they differ, as Liquid Glass UI's
 * GlassLayer keeps them: a tile at the end of a block is round on one side and square on the other.
 */
export function cornersOf(
  style: CornerStyle,
  width: number,
  height: number,
): { radius: number; corners: Corners | undefined } {
  const radius = parseRadius(style.borderTopLeftRadius, width, height)
  const corners = [
    radius,
    parseRadius(style.borderTopRightRadius, width, height),
    parseRadius(style.borderBottomRightRadius, width, height),
    parseRadius(style.borderBottomLeftRadius, width, height),
  ] as const
  return { radius, corners: corners.some((r) => Math.abs(r - radius) > 0.01) ? corners : undefined }
}

/** Distance from (x, y) to the edge of a rounded rectangle: positive inside, negative outside. */
export function insideDistance(x: number, y: number, { width, height, radius, corners }: GlassShape): number {
  const right = x > width / 2
  const own = corners?.[y > height / 2 ? (right ? 2 : 3) : right ? 1 : 0] ?? radius
  const r = Math.max(0, Math.min(own, width / 2, height / 2))
  const qx = Math.abs(x - width / 2) - (width / 2 - r)
  const qy = Math.abs(y - height / 2) - (height / 2 - r)
  const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
  return -outside
}

/**
 * The displacement at (x, y), as a vector of length 0 to 1 pointing into the glass: 1 at the edge,
 * falling off to 0 at the inner end of the bevel, and 0 outside the glass.
 */
export function displacementAt(x: number, y: number, shape: GlassShape, bevel: number): [number, number] {
  const d = insideDistance(x, y, shape)
  if (d <= 0 || d >= bevel || bevel <= 0) return [0, 0]
  const e = 0.5
  const gx = insideDistance(x + e, y, shape) - insideDistance(x - e, y, shape)
  const gy = insideDistance(x, y + e, shape) - insideDistance(x, y - e, shape)
  const length = Math.hypot(gx, gy)
  if (length === 0) return [0, 0]
  const strength = (1 - d / bevel) ** 2
  return [(gx / length) * strength, (gy / length) * strength]
}

/**
 * The map as RGBA bytes, one pixel per CSS pixel: red carries x and green carries y, with 128 for
 * no displacement, the encoding `feDisplacementMap` reads.
 */
export function displacementPixels(shape: GlassShape, bevel: number): Uint8ClampedArray {
  const width = Math.max(1, Math.round(shape.width))
  const height = Math.max(1, Math.round(shape.height))
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [dx, dy] = displacementAt(x + 0.5, y + 0.5, shape, bevel)
      const i = (y * width + x) * 4
      pixels[i] = 128 + 127 * dx
      pixels[i + 1] = 128 + 127 * dy
      pixels[i + 2] = 128
      pixels[i + 3] = 255
    }
  }
  return pixels
}
