/*!
 * The values below are ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/**
 * What the glass shader (glass-shader.ts) is given: its uniforms for one glass, with the values
 * Liquid Glass UI's engine gives its button glass (GlassLayer with its defaults, clear or tinted),
 * at rest or in a pose of a hover, a press and a pull (motion.ts, pull.ts), so the two look the
 * same. Lengths are in design units: one is 1/120 of the glass's height.
 */

import type { Pose } from './pose.ts'
import type { Box } from './mapping.ts'
import { BADGE_DESIGN_HEIGHT, putBadge, putBadgeLight, putBadgeMirror } from './badge-look.ts'
import { putCard, putCardMirror, putFrostPass, UNLIT, type CardLook } from './card-look.ts'
import { putField, type FieldLook } from './field-look.ts'
import { putLens, type LensGlass, type LensPart } from './lens-look.ts'
import {
  aroundHeight,
  aroundWidth,
  AROUND_SCALE,
  deviceHeight,
  deviceWidth,
  reachOf,
  roomTop,
  roomX,
} from './look-room.ts'
import { putShadow, type Shadow } from './shadow-look.ts'
import { putSlide, type SlideLook } from './slide-look.ts'
import { putTinted } from './tinted.ts'

export {
  AROUND_SCALE,
  aroundSize,
  CARD_ROOM,
  deviceHeight,
  deviceWidth,
  reachOf,
  roomFor,
  roomOf,
  type Room,
} from './look-room.ts'

export type Uniform = number | readonly number[]
export type Rgb = readonly [number, number, number]

/** One glass at rest, in CSS pixels. */
export type LookInput = {
  width: number
  height: number
  dpr: number
  /** The corner radius (as wide as half the height on a pill): the top left corner's. */
  radius: number
  /** The four corners' radii (top left, top right, bottom right, bottom left) where they differ: a tile at the end of a block. Default: all four are `radius`. */
  corners?: readonly [number, number, number, number] | undefined
  /** The colour the glass sits on, 0 to 1. */
  surface: Rgb
  /** How far the very edge reads into the glass, in CSS px. Default: the kit's own (44 design units). */
  refraction?: number | undefined
  /** How much of the glass's own colour covers what it shows, 0 to 1. Default 0.6, as the kit's. */
  tint?: number | undefined
  /**
   * Tinted glass (the `tinted` material): its colour, the element's own fill laid over the surface
   * by its alpha, and the colour of its 1 px border line, or null for none. It shows no backdrop
   * and mirrors nothing. Left out: clear glass.
   */
  tinted?: { color: Rgb; border: Rgb | null } | undefined
  /**
   * Where the picture of the surroundings the rim reads lies from the canvas's top left, and its
   * size, in CSS px, when it is one kept from an earlier frame (canvas.ts, Around). Default:
   * one taken around the canvas as it is now.
   */
  around?: Box | undefined
  /** Where interactive glass is on this frame of a hover, a press or a pull. Default: at rest. */
  pose?: Pose | undefined
  /** A drop shadow tuned smaller or larger than button glass's own. Left out: its own. */
  shadow?: Shadow | undefined
  /** Card glass (createGlass's `kind: 'card'`, card.ts). Left out: button glass. */
  card?: CardLook | undefined
  /** Field glass (createGlass's `kind: 'field'`, field-look.ts). Left out: button glass. */
  field?: FieldLook | undefined
  /** Badge glass (createGlass's `kind: 'badge'`, badge-look.ts): their badge's own lens. Left out: button glass. */
  badge?: boolean | undefined
  /** A lens (lens-look.ts): its numbers override these. */
  lens?: LensGlass | undefined
  /** The part of a lens's canvas that is drawn, and the canvas that holds it (lens-part.ts): no uniform here changes for it. Left out: the whole. */
  part?: LensPart | undefined
  /** A slide to confirm's thumb (slide-look.ts): written over this look. Left out: button glass. */
  slide?: SlideLook | undefined
  /** A shape of its own in place of the glass's box: a popup on its way out of its button (popup-look.ts). Left out: its box. */
  grown?: GrownLook | undefined
}

/** A shape drawn in place of a glass's box, and what writes it over the look (popup-look.ts). */
export type GrownLook = {
  /** The button's height as it is on screen: what the glass is shaded for, however large it grows. */
  height: number
  /** The middle of the shape, from the middle of the glass it is drawn on, and its corners (its half size is the pose's). */
  x: number
  y: number
  radius: number
  /** How far along it is, 0 to 1. */
  at: number
  /** How much of the button's light is left, 0 to 1. */
  light: number
  /** The rim shows the page around it, as a button's does. */
  mirrors: boolean
  /** A second body melted into it, in glass of its own. */
  blob?: BlobLook
  /** How much of a press's light spills past the edge (the blob's, where there is one), and whether the blob is spared it. */
  halo?: number
  spares?: boolean
  write(input: LookInput, put: Put, unit: number): void
}

/** A rounded box melted into a shape: its middle from the shape's, half its sides, its corners; how softly it melts, how wide the neck is, how that fades. In px. */
export type BlobLook = {
  x: number
  y: number
  hx: number
  hy: number
  r: number
  soft: number
  neck: number
  fade: readonly [amount: number, reach: number]
  glass: CardLook
}

const DESIGN_HEIGHT = 120

/** Takes one uniform's value: a number, or a vector's components in order. */
export type Put = (name: string, a: number, b?: number, c?: number, d?: number) => void

/** The body's half size as drawn: stretched by a pull. */
export function drawnHalf(half: readonly [number, number], stretch?: readonly [number, number]): [number, number] {
  return [half[0] * (stretch?.[0] ?? 1), half[1] * (stretch?.[1] ?? 1)]
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/** The glass shader's uniforms for one glass, by name (what writeLook gives). */
export function lookUniforms(input: LookInput): Record<string, Uniform> {
  const values: Record<string, Uniform> = {}
  writeLook(input, (name, a, b, c, d) => {
    values[name] = b === undefined ? a : [a, b, c, d].filter((v): v is number => v !== undefined)
  })
  return values
}

/** One design unit of this glass, in CSS px. */
export const unitOf = (input: LookInput): number =>
  Math.max(input.grown?.height ?? input.field?.restHeight ?? input.height, 1) /
  (input.badge === true ? BADGE_DESIGN_HEIGHT : DESIGN_HEIGHT)

const BEVEL = DESIGN_HEIGHT * 0.42
const BADGE_BEVEL = BADGE_DESIGN_HEIGHT * 0.42
/** The bevel of glass pressed all the way. */
const PRESSED_BEVEL = 62

/**
 * Gives `put` every uniform of the glass shader for one glass, one after another. It makes
 * nothing on the way (no object, no array), as it runs for every glass on every frame drawn.
 */
export function writeLook(input: LookInput, put: Put): void {
  const unit = unitOf(input)
  // The samplers, by texture unit.
  put('uBack', 0)
  put('uFront', 1)
  put('uAround', 2)
  put('uFrostPic', 3)
  const pose = input.pose
  // The body's half size as it rests in its host, then as drawn: stretched by a pull.
  const hy = pose?.half[1] ?? input.height / 2
  const dx = (pose?.half[0] ?? input.width / 2) * (pose?.stretch?.[0] ?? 1)
  const dy = hy * (pose?.stretch?.[1] ?? 1)
  const pressed = pose?.press ?? 0
  // The glass's shape as the engine sees it. A corner at least half the shorter side is a pill;
  // glass with real corners has a bevel no deeper than 1.2 × its radius, and its bend follows
  // corners at least as round as the bend is deep (a band of 0.35 × the full bevel; tinted glass
  // bends nothing and has none), or it breaks on the diagonals. A press deepens the bevel, and
  // real corners swell with the glass (but not with a pull's stretch).
  const pill = input.radius >= Math.min(input.width, input.height) / 2 - 0.5
  const corner = pill ? 999 : input.radius * (hy / (input.height / 2))
  const bevel = input.badge === true ? BADGE_BEVEL : lerp(BEVEL, PRESSED_BEVEL, pressed)
  const radius = Math.max(0, Math.min(corner, dx - 0.5, dy - 0.5) / unit)
  const band =
    pill || input.tinted !== undefined || input.field !== undefined
      ? 0
      : bevel * 0.35 * Math.max(0.05, input.card?.bendDepth ?? 1)
  const field = Math.min(Math.max(radius, band), Math.max(0, (Math.min(dx, dy) - 0.5) / unit))
  const { dpr } = input
  const pulled = pose?.pulled
  put('uSize', deviceWidth(input), deviceHeight(input))
  if (pulled === undefined) put('uRoom', 0, 0)
  else put('uRoom', pulled.x * dpr, pulled.top * dpr)
  put('uUnit', unit * dpr)
  put('uDevicePx', 1 / (unit * dpr))
  put('uCssPx', 1 / unit)
  put('uCenter', (roomX(input) + input.width / 2) / unit, (roomTop(input) + input.height / 2) / unit)
  put('uHalf', Math.max(dx / unit, 0.5), Math.max(dy / unit, 0.5))
  put('uRadius', radius)
  put('uBand', band)
  put('uFieldRadius', field)
  putCorners(input, put, unit, dx, dy, radius, band)
  put('uBodyX', (pose?.bodyX ?? 0) / unit)
  putFrostPass(input, put, deviceWidth(input), deviceHeight(input))
  material(input, put, unit, Math.max(pill ? bevel : Math.min(bevel, (corner / unit) * 1.2), 2), pressed)
  light(input, put, unit, pressed)
  mirror(input, put, unit, dx, dy)
  putKind(input, put, unit)
  input.grown?.write(input, put, unit)
}

/**
 * The body's four corners (uCorners) and the radius its bend follows at each (uFieldCorners), as the
 * engine gives them: the top left's own, and the others where the host's corners differ (a tile at
 * the end of a block). A pill has no corners of its own. They swell with the glass as the radius does.
 */
function putCorners(
  input: LookInput,
  put: Put,
  unit: number,
  dx: number,
  dy: number,
  radius: number,
  band: number,
): void {
  const pill = input.radius >= Math.min(input.width, input.height) / 2 - 0.5
  const own = pill ? undefined : input.corners
  const scale = (input.pose?.half[1] ?? input.height / 2) / (input.height / 2)
  const reach = Math.max(0, (Math.min(dx, dy) - 0.5) / unit)
  const tr = own === undefined ? radius : Math.max(0, Math.min(own[1] * scale, dx - 0.5, dy - 0.5) / unit)
  const br = own === undefined ? radius : Math.max(0, Math.min(own[2] * scale, dx - 0.5, dy - 0.5) / unit)
  const bl = own === undefined ? radius : Math.max(0, Math.min(own[3] * scale, dx - 0.5, dy - 0.5) / unit)
  const field = (corner: number): number => Math.min(Math.max(corner, band), reach)
  put('uCorners', radius, tr, br, bl)
  put('uFieldCorners', field(radius), field(tr), field(br), field(bl))
}

/** What field glass, a lens and a slide's thumb change of the numbers above: their own. */
function putKind(input: LookInput, put: Put, unit: number): void {
  if (input.field !== undefined) putField(input, input.field, put, unit)
  if (input.lens !== undefined) putLens(input.lens, input, put)
  if (input.slide !== undefined) putSlide(input, input.slide, put)
}

/** Whether the glass on this surface is light (white) or dark (black) glass: what text on it should follow. */
export function toneOf(surface: Rgb): 'light' | 'dark' {
  return 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2] > 0.5 ? 'light' : 'dark'
}

function material(input: LookInput, put: Put, unit: number, bevel: number, pressed: number): void {
  const { surface } = input
  put('uBlurShift', Math.log2(Math.max((unit * input.dpr) / 2.27, 1e-3)))
  put('uBezel', 0, 0, 1, 0)
  put('uBezelShine', 0)
  put('uBevel', bevel)
  put('uSurface', surface[0], surface[1], surface[2])
  put('uEdgeClear', input.badge === true ? 0 : 0.2)
  if (input.card !== undefined) {
    putCard(input, input.card, put, unit, pressed)
    return
  }
  put('uBackSkip', 0)
  put('uFrostBlur', 0)
  put('uFrostMix', 1)
  put('uRadial', 0, 0)
  put('uBendCurve', 1.6)
  put('uEdgeBand', 0.35)
  put('uSaturation', 1)
  put('uFrostEdge', 1)
  put('uBorderAlpha', 1)
  put('uOutlineWidth', 0)
  if (input.badge === true) {
    putBadge(put, surface)
    return
  }
  if (input.tinted !== undefined) {
    putTinted(input.tinted, unit, put)
    return
  }
  // The glass's own colour: white on a light page, black on a dark one.
  const tint = toneOf(surface) === 'light' ? 1 : 0
  // A press bends the rim less: 44 design units at rest, 37 pressed.
  const bend = lerp(44, 37, pressed)
  put('uTextured', 1)
  put('uRefract', input.refraction === undefined ? bend : (input.refraction / unit) * (bend / 44))
  put('uMag', 0)
  put('uDisp', 0.12)
  put('uBlurCenter', 0.35)
  put('uBlurEdge', 2.2)
  put('uFrost', Math.min(1, Math.max(0, input.tint ?? 0.6)))
  put('uColor', tint, tint, tint)
  put('uBorder', tint, tint, tint)
  put('uBorderWidth', 0)
  put('uOutline', tint, tint, tint, 0)
  put('uBlobLook', tint, tint, tint, 1)
}

/**
 * The light: rim, inner shading, top reflection, caustic and the drop shadow, which a press makes
 * darker, softer and longer; the rim's lean to the mouse, the flash of a press and the light under it.
 */
function light(input: LookInput, put: Put, unit: number, pressed: number): void {
  const glow = input.pose?.glow
  const lit = input.pose?.light
  const strength = input.card === undefined ? 1 : UNLIT
  put('uRim', 0.55 * strength)
  put('uCaustic', 0.08 * strength)
  put('uInner', 0.1 * strength)
  put('uTopRefl', 0.3 * strength)
  put('uTopBase', 0.02 * strength)
  put('uRimWidth', 1)
  put('uFresnel', 0.02)
  if (input.badge === true) {
    putBadgeLight(put)
    put('uShadowFlush', 0)
  } else putShadow(put, input.shadow, pressed, input.card !== undefined)
  put('uLightDir', input.pose?.lightDir[0] ?? 0, input.pose?.lightDir[1] ?? -1)
  put('uLightMix', input.pose?.lightMix ?? 0)
  if (glow === undefined) put('uGlow', 0, 0, 0, 0)
  else put('uGlow', glow[0] / unit, glow[1] / unit, glow[2] / unit, glow[3])
  put('uGlowHalo', 0, 0)
  put('uGlowBlob', 1)
  if (lit === undefined) put('uLight', 0, 0, 1, 0)
  else put('uLight', lit[0] / unit, lit[1] / unit, lit[2] / unit, lit[3])
  const drop = input.pose?.drop
  if (drop === undefined) put('uDrop', 0, 0, 0)
  else put('uDrop', drop.x / unit, drop.r / unit, drop.k / unit)
  // The discs in the neck between the two go in as a row of droplets.
  const fill = drop?.fill ?? []
  for (const [i, d] of fill.entries()) put(`uDrops[${i}]`, d.x / unit, 0, d.r / unit, d.k / unit)
  put('uDropCount', fill.length)
  put('uBlob', 0, 0, 0, 0)
  put('uBlobShape', 0, 0)
  put('uBlobNeck', 0, 0)
  put('uBlobFade', 0, 0.5)
  put('uBlobMat', 0, 0, 1.6, 0.35)
  put('uBlobLine', 0, 0, 0, 1)
  put('uNearCount', 0)
}

/**
 * What the rim mirrors of the surroundings (the engine's MIRROR), read from their picture. Tinted
 * glass mirrors nothing and takes no picture.
 */
function mirror(input: LookInput, put: Put, unit: number, dx: number, dy: number): void {
  const tinted = input.tinted !== undefined
  const reach = tinted || input.badge === true ? Infinity : reachOf(input.height)
  const deep = (0.58 * Math.max(1, Math.min(dx, dy, reach))) / unit
  if (input.badge === true) {
    putBadgeMirror(put, deep)
    return
  }
  if (input.card !== undefined) {
    putCardMirror(input, put, unit, deep, reach)
    return
  }
  const seen = tinted ? 0 : 1
  put('uMirror', seen, 0.7 * seen, deep, 0.65)
  put('uSoft', tinted ? 0 : reach / unit)
  put('uSeen', 0.25, 0.35, 0.4, 1.8)
  put('uBounce', 0.6, seen)
  put('uFall', 1)
  put('uUnder', 0.08, 0.24)
  const around = input.around
  if (tinted) put('uAroundBox', 0, 0, 1, 1)
  else if (around === undefined) {
    put(
      'uAroundBox',
      -reach / unit,
      -reach / unit,
      aroundWidth(input, reach) / AROUND_SCALE / unit,
      aroundHeight(input, reach) / AROUND_SCALE / unit,
    )
  } else put('uAroundBox', around.x / unit, around.y / unit, around.width / unit, around.height / unit)
  put('uAroundScale', tinted ? 1 : AROUND_SCALE * unit)
  put('uReach', tinted ? 0 : reach / unit)
}
