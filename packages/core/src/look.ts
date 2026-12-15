/**
 * What the glass shader (glass-shader.ts) is given: its uniforms for one glass, worked out the way
 * Liquid Glass UI's engine works them out. The shader's lengths are in design units: one is
 * 1/120 of the glass's height (its DESIGN_HEIGHT).
 */

export type Uniform = number | readonly number[]

/** One glass, in CSS pixels, and its material. */
export type LookInput = {
  width: number
  height: number
  dpr: number
  radius: number
  refraction: number
  bevel: number
  blur: number
  saturate: number
}

const DESIGN_HEIGHT = 120

/** The samplers, by texture unit: the backdrop, and three the tier does not use yet. */
export const SAMPLERS: Readonly<Record<string, number>> = { uBack: 0, uFront: 1, uAround: 2, uFrostPic: 3 }

/** The canvas's size in device pixels. */
export function deviceSize(input: LookInput): [number, number] {
  return [Math.max(1, Math.round(input.width * input.dpr)), Math.max(1, Math.round(input.height * input.dpr))]
}

export function lookUniforms(input: LookInput): Record<string, Uniform> {
  const unit = Math.max(input.height, 1) / DESIGN_HEIGHT
  const hx = input.width / 2
  const hy = input.height / 2
  const radius = Math.max(0, Math.min(input.radius, hx - 0.5, hy - 0.5) / unit)
  return {
    ...SAMPLERS,
    ...placement(input, unit, hx, hy, radius),
    ...material(input, unit),
    ...stillParts(),
  }
}

function placement(input: LookInput, unit: number, hx: number, hy: number, radius: number): Record<string, Uniform> {
  return {
    uSize: deviceSize(input),
    uRoom: [0, 0],
    uUnit: unit * input.dpr,
    uDevicePx: 1 / (unit * input.dpr),
    uCssPx: 1 / unit,
    uCenter: [hx / unit, hy / unit],
    uHalf: [Math.max(hx / unit, 0.5), Math.max(hy / unit, 0.5)],
    uRadius: radius,
    uBand: 0,
    uFieldRadius: radius,
    uCorners: [radius, radius, radius, radius],
    uFieldCorners: [radius, radius, radius, radius],
    uBodyX: 0,
  }
}

function material(input: LookInput, unit: number): Record<string, Uniform> {
  return {
    uTextured: 1,
    uRefract: input.refraction / unit,
    uMag: 0,
    uDisp: 0,
    uBlurCenter: 0,
    uBlurEdge: 0,
    uBlurShift: Math.log2(Math.max((unit * input.dpr) / 2.27, 1e-3)),
    uFrost: 0,
    uBackSkip: 0,
    uFrostBlur: Math.max(0, input.blur) / unit,
    uFrostMix: 1,
    uRadial: [0, 0],
    uBezel: [0, 0, 1, 0],
    uBezelShine: 0,
    uBevel: Math.max(input.bevel / unit, 2),
    uBendCurve: 1.6,
    uEdgeBand: 0.35,
    uSaturation: Math.max(0, input.saturate),
    uFrostEdge: 1,
    uSurface: [1, 1, 1],
    uColor: [1, 1, 1],
    uBorder: [1, 1, 1],
  }
}

/** What the tier does not draw yet (light, shadow, mirror, droplets, neighbours): all off. */
function stillParts(): Record<string, Uniform> {
  return {
    uRim: 0,
    uCaustic: 0,
    uInner: 0,
    uTopRefl: 0,
    uTopBase: 0,
    uRimWidth: 1,
    uFresnel: 0,
    uShadow: 0,
    uShadowSoft: 0,
    uShadowOffset: 0,
    uShadowFlush: 0,
    uEdgeClear: 0,
    uBorderWidth: 0,
    uBorderAlpha: 0,
    uOutline: [1, 1, 1, 0],
    uOutlineWidth: 0,
    uLightDir: [0, -1],
    uLightMix: 0,
    uGlow: [0, 0, 0, 0],
    uGlowHalo: [0, 0],
    uGlowBlob: 1,
    uLight: [0, 0, 0, 0],
    uMirror: [0, 0, 1, 0],
    uSoft: 0,
    uSeen: [0.4, 0.3, 0.3, 1],
    uBounce: [0, 0],
    uFall: 1,
    uUnder: [0, 0.001],
    uAroundBox: [0, 0, 1, 1],
    uAroundScale: 1,
    uReach: 0,
    uFrostPass: [0, 0, 0, 0],
    uDrop: [0, 0, 0],
    uDropCount: 0,
    uBlob: [0, 0, 0, 0],
    uBlobShape: [0, 0],
    uBlobNeck: [0, 0],
    uBlobFade: [0, 0.5],
    uBlobMat: [0, 0, 1.6, 0.35],
    uBlobLine: [0, 0, 0, 1],
    uBlobLook: [1, 1, 1, 1],
    uNearCount: 0,
    uNearFade: 0,
  }
}
