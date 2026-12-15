/*!
 * The values below are ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What the glass shader (glass-shader.ts) is given: its uniforms for one glass, with the values
 * Liquid Glass UI's engine gives its clear button glass at rest (GlassLayer with its defaults), so
 * the two look the same. Lengths are in design units: one is 1/120 of the glass's height.
 */

export type Uniform = number | readonly number[]
export type Rgb = readonly [number, number, number]

/** One glass at rest, in CSS pixels. */
export type LookInput = {
  width: number
  height: number
  dpr: number
  /** The corner radius (as wide as half the height on a pill). */
  radius: number
  /** The colour the glass sits on, 0 to 1. */
  surface: Rgb
  /** How far the very edge reads into the glass, in CSS px. Default: the kit's own (44 design units). */
  refraction?: number | undefined
  /** How much of the glass's own colour covers what it shows, 0 to 1. Default 0.6, as the kit's. */
  tint?: number | undefined
}

/** Where the canvas lies around the glass, in CSS px: room for the shadow below. */
export type Room = { x: number; top: number; bottom: number }

const DESIGN_HEIGHT = 120
/** How much smaller the picture of the surroundings is drawn than the page (the engine's AROUND_SCALE). */
export const AROUND_SCALE = 0.5

/** The samplers, by texture unit. */
export const SAMPLERS: Readonly<Record<string, number>> = { uBack: 0, uFront: 1, uAround: 2, uFrostPic: 3 }

export function roomOf(height: number): Room {
  return { x: 8, top: 10, bottom: Math.round(height * 0.8 + 4) }
}

/** How far the rim looks out, in CSS px (MIRROR.reach × height, 24 to 96). */
export function reachOf(height: number): number {
  return Math.min(Math.max(height * 0.55, 24), 96)
}

/** The canvas's size in device pixels. */
export function deviceSize(input: LookInput): [number, number] {
  const room = roomOf(input.height)
  return [
    Math.max(1, Math.round((input.width + 2 * room.x) * input.dpr)),
    Math.max(1, Math.round((input.height + room.top + room.bottom) * input.dpr)),
  ]
}

/** The picture of the surroundings: its size in pixels. */
export function aroundSize(input: LookInput): [number, number] {
  const room = roomOf(input.height)
  const reach = reachOf(input.height)
  return [
    Math.max(2, Math.ceil((input.width + 2 * room.x + 2 * reach) * AROUND_SCALE)),
    Math.max(2, Math.ceil((input.height + room.top + room.bottom + 2 * reach) * AROUND_SCALE)),
  ]
}

export function lookUniforms(input: LookInput): Record<string, Uniform> {
  const unit = Math.max(input.height, 1) / DESIGN_HEIGHT
  return { ...SAMPLERS, ...placement(input, unit), ...material(input, unit), ...light(), ...mirror(input, unit) }
}

const BEVEL = DESIGN_HEIGHT * 0.42

/**
 * The glass's shape as the engine sees it. A corner at least half the shorter side is a pill;
 * glass with real corners has a bevel no deeper than 1.2 × its radius, and its bend follows corners
 * at least as round as the bend is deep (a band of 0.35 × the full bevel), or it breaks on the
 * diagonals.
 */
function shapeOf(input: LookInput, unit: number): { radius: number; field: number; bevel: number; band: number } {
  const hx = input.width / 2
  const hy = input.height / 2
  const pill = input.radius >= Math.min(input.width, input.height) / 2 - 0.5
  const corner = pill ? 999 : input.radius
  const radius = Math.max(0, Math.min(corner, hx - 0.5, hy - 0.5) / unit)
  const band = pill ? 0 : BEVEL * 0.35
  const field = Math.min(Math.max(radius, band), Math.max(0, (Math.min(hx, hy) - 0.5) / unit))
  return { radius, field, bevel: pill ? BEVEL : Math.min(BEVEL, (corner / unit) * 1.2), band }
}

function placement(input: LookInput, unit: number): Record<string, Uniform> {
  const room = roomOf(input.height)
  const hx = input.width / 2
  const hy = input.height / 2
  const { radius, field, band } = shapeOf(input, unit)
  return {
    uSize: deviceSize(input),
    uRoom: [0, 0],
    uUnit: unit * input.dpr,
    uDevicePx: 1 / (unit * input.dpr),
    uCssPx: 1 / unit,
    uCenter: [(room.x + hx) / unit, (room.top + hy) / unit],
    uHalf: [Math.max(hx / unit, 0.5), Math.max(hy / unit, 0.5)],
    uRadius: radius,
    uBand: band,
    uFieldRadius: field,
    uCorners: [radius, radius, radius, radius],
    uFieldCorners: [field, field, field, field],
    uBodyX: 0,
  }
}

/** The glass's own colour: white on a light page, black on a dark one. */
function tintOf(surface: Rgb): Rgb {
  return 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2] > 0.5 ? [1, 1, 1] : [0, 0, 0]
}

function material(input: LookInput, unit: number): Record<string, Uniform> {
  const tint = tintOf(input.surface)
  return {
    uTextured: 1,
    uRefract: input.refraction === undefined ? 44 : input.refraction / unit,
    uMag: 0,
    uDisp: 0.12,
    uBlurCenter: 0.35,
    uBlurEdge: 2.2,
    uBlurShift: Math.log2(Math.max((unit * input.dpr) / 2.27, 1e-3)),
    uFrost: Math.min(1, Math.max(0, input.tint ?? 0.6)),
    uBackSkip: 0,
    uFrostBlur: 0,
    uFrostMix: 1,
    uRadial: [0, 0],
    uBezel: [0, 0, 1, 0],
    uBezelShine: 0,
    uBevel: Math.max(shapeOf(input, unit).bevel, 2),
    uBendCurve: 1.6,
    uEdgeBand: 0.35,
    uSaturation: 1,
    uFrostEdge: 1,
    uSurface: input.surface,
    uColor: tint,
    uBorder: tint,
    uEdgeClear: 0.2,
    uBorderWidth: 0,
    uBorderAlpha: 1,
    uOutline: [...tint, 0],
    uBlobLook: [...tint, 1],
    uOutlineWidth: 0,
  }
}

/** The light at rest: rim, inner shading, top reflection, caustic and the drop shadow. No press, no pointer. */
function light(): Record<string, Uniform> {
  return {
    uRim: 0.55,
    uCaustic: 0.08,
    uInner: 0.1,
    uTopRefl: 0.3,
    uTopBase: 0.02,
    uRimWidth: 1,
    uFresnel: 0.02,
    uShadow: 0.066,
    uShadowSoft: 20.4,
    uShadowOffset: 11,
    uShadowFlush: 0,
    uLightDir: [0, -1],
    uLightMix: 0,
    uGlow: [0, 0, 0, 0],
    uGlowHalo: [0, 0],
    uGlowBlob: 1,
    uLight: [0, 0, 1, 0],
    uFrostPass: [0, 0, 0, 0],
    uDrop: [0, 0, 0],
    uDropCount: 0,
    uBlob: [0, 0, 0, 0],
    uBlobShape: [0, 0],
    uBlobNeck: [0, 0],
    uBlobFade: [0, 0.5],
    uBlobMat: [0, 0, 1.6, 0.35],
    uBlobLine: [0, 0, 0, 1],
    uNearCount: 0,
  }
}

/** What the rim mirrors of the surroundings (the engine's MIRROR), read from their picture. */
function mirror(input: LookInput, unit: number): Record<string, Uniform> {
  const reach = reachOf(input.height)
  const [aw, ah] = aroundSize(input)
  const deep = (0.58 * Math.max(1, Math.min(input.width / 2, input.height / 2, reach))) / unit
  return {
    uMirror: [1, 0.7, deep, 0.65],
    uSoft: reach / unit,
    uSeen: [0.25, 0.35, 0.4, 1.8],
    uBounce: [0.6, 1],
    uFall: 1,
    uUnder: [0.08, 0.24],
    uAroundBox: [-reach / unit, -reach / unit, aw / AROUND_SCALE / unit, ah / AROUND_SCALE / unit],
    uAroundScale: AROUND_SCALE * unit,
    uReach: reach / unit,
  }
}
