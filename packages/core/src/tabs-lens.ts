/*!
 * Ported from Liquid Glass UI's GlassLens (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-lens.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * The lens of tabs as plain state and arithmetic (no DOM): where it is, how it swells under a press,
 * and the numbers the glass shader is given for it (lens-look.ts). The lens slides to the selected
 * tab on springs, swells while it travels or is held, and is clear glass then; at rest it is frosted
 * all over and the flat highlight shows instead.
 */

import type { LensGlass, LensPart } from './lens-look.ts'
import { partOf } from './lens-part.ts'
import type { Rgb } from './look.ts'
import { clamp, lerp, stepSpring, type Spring } from './motion.ts'

/** One option is designed 80 units tall; the optics are scaled to the slider's 120-unit lens. */
export const OPTION_UNITS = 80
export const OPTICS: number = (OPTION_UNITS * 1.35) / 120
/** The lens swells while it travels: width +12 %, height +35 %. */
const TRAVEL_W = 0.12
const TRAVEL_H = 0.35
/** A press on another tab is held this long (ms) before glass appears under it; a quicker click sends the lens travelling. */
export const HOLD = 100
/** The click that chooses comes right after the press is let go: this long (ms) without one, and the glass that appeared goes out. */
export const GRACE = 80
/** As far as a press goes, past 1 and back on its spring. */
const PRESS_MOST = 1.1
/** Room beside the lens's canvas, in CSS px. */
export const PAD_X = 16

export const SPRINGS = {
  slide: { omega: 14, zeta: 0.75 },
  drag: { omega: 40, zeta: 0.999 },
  press: { omega: 16, zeta: 0.6 },
} as const

/** A tab's centre and size in CSS px from the tab list's top left corner; `r` = its corner radius, null for a pill. */
export type Box = { x: number; y: number; w: number; h: number; r: number | null }

/** The lens on one frame: its place and size on springs, how far it is pressed, and how much of it has grown out of a press. */
export class LensState {
  readonly x: Spring = { x: 0, v: 0 }
  readonly y: Spring = { x: 0, v: 0 }
  readonly w: Spring = { x: 0, v: 0 }
  readonly h: Spring = { x: 0, v: 0 }
  /** The corner radius of a rounded-rectangle lens; it travels with the size. */
  readonly r: Spring = { x: 0, v: 0 }
  readonly press: Spring = { x: 0, v: 0 }
  /** The size of glass that appears apart from the selection: it grows out of the press, 0 to 1. */
  readonly bud: Spring = { x: 1, v: 0 }

  /** Puts the lens on `box`, at rest. */
  place(box: Box): void {
    this.x.x = box.x
    this.y.x = box.y
    this.w.x = box.w
    this.h.x = box.h
    this.r.x = box.r ?? Math.min(box.w, box.h) / 2
    this.x.v = this.y.v = this.w.v = this.h.v = this.r.v = 0
  }

  /** Back to nothing pressed and a whole lens. */
  reset(): void {
    this.press.x = this.press.v = 0
    this.bud.x = 1
    this.bud.v = 0
  }

  /** Moves the lens towards `goal`, on the drag's spring while `dragging`. True while it still moves. */
  slide(goal: Box, dragging: boolean, dt: number): boolean {
    const spring = dragging ? SPRINGS.drag : SPRINGS.slide
    const moved = [
      stepSpring(this.x, goal.x, spring, dt),
      stepSpring(this.y, goal.y, spring, dt),
      stepSpring(this.w, goal.w, spring, dt),
      stepSpring(this.h, goal.h, spring, dt),
      goal.r !== null && stepSpring(this.r, goal.r, spring, dt),
    ]
    return moved.includes(true)
  }

  /** The lens as a goal: where it is now, so that it stays there. */
  here(r: number | null): Box {
    return { x: this.x.x, y: this.y.x, w: this.w.x, h: this.h.x, r }
  }
}

/** What the lens is drawn from on one frame, apart from its state. */
export type LensScene = {
  /** The tab it rests on, and the tab list's size. */
  target: Box
  list: { width: number; height: number }
  /** The lens's colour (the flat highlight's), and the colour it sits on. */
  color: Rgb
  surface: Rgb
  dpr: number
  /** The rim light's lean, and the light under a press and the flash (pose.ts), in CSS px from the lens's centre. */
  light: Pick<LensGlass, 'lightDir' | 'lightMix' | 'light' | 'glow'>
}

/** The lens's canvas: its place around the tab list and its size, in CSS px. */
export type LensCanvas = { left: number; top: number; width: number; height: number }

/** The canvas around a tab list that the lens may reach: room for the larger of the lens and its target, and for its shadow. */
export function canvasOf(state: LensState, scene: LensScene): LensCanvas {
  const tall = Math.max(scene.target.h, state.h.x)
  const top = Math.round(tall * 0.3 + 6)
  const bottom = Math.round(tall * 1.1 + 8)
  return {
    left: -PAD_X,
    top: -top,
    width: scene.list.width + 2 * PAD_X,
    height: scene.list.height + top + bottom,
  }
}

/**
 * The lens as the glass shader takes it, or null where it is too small to draw (glass that grows out
 * of a press, at its start). `pressed`: how far the press has gone (clear glass); `canvas`: from `canvasOf`.
 */
export function lensOf(state: LensState, scene: LensScene, canvas: LensCanvas): LensGlass | null {
  const s = clamp(state.bud.x, 0, 1.15)
  if (s < 0.02) return null
  const p = clamp(state.press.x, -0.12, 1.15)
  const pc = clamp(state.press.x)
  const frost = 1 - pc
  // The optics follow the lens's own height, so they scale as it changes size.
  const unit = (state.h.x / OPTION_UNITS) * s
  const swell = 1 + TRAVEL_H * p
  const hx = (state.w.x / 2) * (1 + TRAVEL_W * p) * s
  const hy = (state.h.x / 2) * swell * s
  const bevel = lerp(OPTION_UNITS * 0.42, 62 * OPTICS, pc)
  const pill = scene.target.r === null
  // The highlight's corners grow with the glass; a pill stays a pill.
  const radius = pill ? 999 : Math.min(state.r.x * swell * s, hx, hy)
  return {
    unit,
    dpr: scene.dpr,
    cx: -canvas.left + state.x.x,
    cy: -canvas.top + state.y.x,
    hx,
    hy,
    radius,
    // Shading deeper than a square corner would meet in diagonal seams: the bevel stays within the corner.
    bevel: pill ? bevel : Math.min(bevel, (radius / unit) * 1.2),
    band: pill ? 0 : bevel * 0.35,
    strength: pc,
    refract: lerp(6, 37, pc) * OPTICS * lerp(0.06, 1, pc),
    magnify: 0.12 * pc,
    dispersion: 0.12 * pc,
    blurCenter: lerp(0.35, 4, frost),
    blurEdge: lerp(2.2, 4, frost),
    frost,
    shadow: 0.12 * lerp(0.55, 1, pc),
    shadowSoftness: 34 * OPTICS * lerp(0.6, 1, pc),
    shadowOffset: 22 * OPTICS * lerp(0.5, 1, pc),
    color: scene.color,
    surface: scene.surface,
    reflectionHeight: Math.max(scene.target.h, state.h.x),
    ...scene.light,
  }
}

/** The lens pressed as far as it goes, and as large as the larger of what it is and of the tab it goes to: its canvas has room for it. */
function swollenOf(state: LensState, scene: LensScene, canvas: LensCanvas): LensGlass | null {
  const swollen = new LensState()
  const { target } = scene
  const [w, h] = [Math.max(target.w, state.w.x), Math.max(target.h, state.h.x)]
  swollen.place({ x: state.x.x, y: state.y.x, w, h, r: target.r })
  swollen.press.x = PRESS_MOST
  return lensOf(swollen, scene, canvas)
}

/**
 * The canvas that goes along with the lens: which part of the whole one (`box`, `size` in device px) it is on this frame,
 * and its style. `room`: its size so far (partOf); `edge`: the tab list, whose borders its corner is inside of.
 */
export function placeOf(
  lens: LensGlass,
  { state, scene, box }: { state: LensState; scene: LensScene; box: LensCanvas },
  size: { width: number; height: number },
  room: { width: number; height: number },
  edge: { clientLeft: number; clientTop: number },
): { part: LensPart; style: string } {
  const part = partOf(lens, swollenOf(state, scene, box) ?? lens, size, room)
  const { x, y, width, height } = part.canvas
  const { dpr } = scene
  const left = box.left + x / dpr - edge.clientLeft
  const top = box.top + (size.height - y - height) / dpr - edge.clientTop
  return { part, style: `left:${left}px;top:${top}px;width:${width / dpr}px;height:${height / dpr}px` }
}
