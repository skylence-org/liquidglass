/*!
 * The values below are ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What the glass shader (glass-shader.ts) is given: its uniforms for one glass, with the values
 * Liquid Glass UI's engine gives its clear button glass (GlassLayer with its defaults), at rest or
 * in a pose of a hover and a press (motion.ts), so the two look the same. Lengths are in design
 * units: one is 1/120 of the glass's height.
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
  /** Where interactive glass is on this frame of a hover or a press. Default: at rest. */
  pose?: Pose | undefined
}

/**
 * Interactive glass on one frame (see motion.ts). Lengths in CSS px of the glass's canvas, from
 * the body's centre.
 */
export type Pose = {
  /** The body's half width and half height. */
  half: readonly [number, number]
  /** How far a press has gone, 0 to 1. */
  press: number
  /** The canvas's room around the glass. */
  room: Room
  /** The flash of a press (uGlow): its centre, its reach and its amount. Undefined while it is out. */
  glow?: readonly [number, number, number, number] | undefined
  /** The light under a press (uLight): its centre, its radius and how white. Undefined while it is out. */
  light?: readonly [number, number, number, number] | undefined
  /** Where the rim light comes from (a unit vector) and how much the rim leans to it. */
  lightDir: readonly [number, number]
  lightMix: number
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

/** The canvas's room around this glass: at rest, or as its pose has it. */
export function roomFor(input: LookInput): Room {
  return input.pose?.room ?? roomOf(input.height)
}

function halfOf(input: LookInput): readonly [number, number] {
  return input.pose?.half ?? [input.width / 2, input.height / 2]
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/** How far the rim looks out, in CSS px (MIRROR.reach × height, 24 to 96). */
export function reachOf(height: number): number {
  return Math.min(Math.max(height * 0.55, 24), 96)
}

/** The canvas's size in device pixels. */
export function deviceSize(input: LookInput): [number, number] {
  const room = roomFor(input)
  return [
    Math.max(1, Math.round((input.width + 2 * room.x) * input.dpr)),
    Math.max(1, Math.round((input.height + room.top + room.bottom) * input.dpr)),
  ]
}

/** The picture of the surroundings: its size in pixels. */
export function aroundSize(input: LookInput): [number, number] {
  const room = roomFor(input)
  const reach = reachOf(input.height)
  return [
    Math.max(2, Math.ceil((input.width + 2 * room.x + 2 * reach) * AROUND_SCALE)),
    Math.max(2, Math.ceil((input.height + room.top + room.bottom + 2 * reach) * AROUND_SCALE)),
  ]
}

export function lookUniforms(input: LookInput): Record<string, Uniform> {
  const unit = Math.max(input.height, 1) / DESIGN_HEIGHT
  return {
    ...SAMPLERS,
    ...placement(input, unit),
    ...material(input, unit),
    ...light(input, unit),
    ...mirror(input, unit),
  }
}

const BEVEL = DESIGN_HEIGHT * 0.42
/** The bevel of glass pressed all the way. */
const PRESSED_BEVEL = 62

/**
 * The glass's shape as the engine sees it. A corner at least half the shorter side is a pill;
 * glass with real corners has a bevel no deeper than 1.2 × its radius, and its bend follows corners
 * at least as round as the bend is deep (a band of 0.35 × the full bevel), or it breaks on the
 * diagonals. A press deepens the bevel, and real corners swell with the glass.
 */
function shapeOf(input: LookInput, unit: number): { radius: number; field: number; bevel: number; band: number } {
  const [hx, hy] = halfOf(input)
  const pill = input.radius >= Math.min(input.width, input.height) / 2 - 0.5
  const corner = pill ? 999 : input.radius * (hy / (input.height / 2))
  const bevel = lerp(BEVEL, PRESSED_BEVEL, input.pose?.press ?? 0)
  const radius = Math.max(0, Math.min(corner, hx - 0.5, hy - 0.5) / unit)
  const band = pill ? 0 : bevel * 0.35
  const field = Math.min(Math.max(radius, band), Math.max(0, (Math.min(hx, hy) - 0.5) / unit))
  return { radius, field, bevel: pill ? bevel : Math.min(bevel, (corner / unit) * 1.2), band }
}

function placement(input: LookInput, unit: number): Record<string, Uniform> {
  const room = roomFor(input)
  const [hx, hy] = halfOf(input)
  const { radius, field, band } = shapeOf(input, unit)
  return {
    uSize: deviceSize(input),
    uRoom: [0, 0],
    uUnit: unit * input.dpr,
    uDevicePx: 1 / (unit * input.dpr),
    uCssPx: 1 / unit,
    uCenter: [(room.x + input.width / 2) / unit, (room.top + input.height / 2) / unit],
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
  return toneOf(surface) === 'light' ? [1, 1, 1] : [0, 0, 0]
}

/** Whether the glass on this surface is light (white) or dark (black) glass: what text on it should follow. */
export function toneOf(surface: Rgb): 'light' | 'dark' {
  return 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2] > 0.5 ? 'light' : 'dark'
}

function material(input: LookInput, unit: number): Record<string, Uniform> {
  const tint = tintOf(input.surface)
  // A press bends the rim less: 44 design units at rest, 37 pressed.
  const bend = lerp(44, 37, input.pose?.press ?? 0)
  return {
    uTextured: 1,
    uRefract: input.refraction === undefined ? bend : (input.refraction / unit) * (bend / 44),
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

/**
 * The light: rim, inner shading, top reflection, caustic and the drop shadow, which a press makes
 * darker, softer and longer; the rim's lean to the mouse, the flash of a press and the light under it.
 */
function light(input: LookInput, unit: number): Record<string, Uniform> {
  const pressed = input.pose?.press ?? 0
  const glow = input.pose?.glow
  const lit = input.pose?.light
  return {
    uRim: 0.55,
    uCaustic: 0.08,
    uInner: 0.1,
    uTopRefl: 0.3,
    uTopBase: 0.02,
    uRimWidth: 1,
    uFresnel: 0.02,
    uShadow: 0.12 * lerp(0.55, 1, pressed),
    uShadowSoft: 34 * lerp(0.6, 1, pressed),
    uShadowOffset: 22 * lerp(0.5, 1, pressed),
    uShadowFlush: 0,
    uLightDir: input.pose?.lightDir ?? [0, -1],
    uLightMix: input.pose?.lightMix ?? 0,
    uGlow: glow === undefined ? [0, 0, 0, 0] : [glow[0] / unit, glow[1] / unit, glow[2] / unit, glow[3]],
    uGlowHalo: [0, 0],
    uGlowBlob: 1,
    uLight: lit === undefined ? [0, 0, 1, 0] : [lit[0] / unit, lit[1] / unit, lit[2] / unit, lit[3]],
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
  const [hx, hy] = halfOf(input)
  const deep = (0.58 * Math.max(1, Math.min(hx, hy, reach))) / unit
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
