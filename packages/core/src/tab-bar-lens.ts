/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * glass-tab-bar.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/** A tab bar and its lens as numbers: how the bar is laid out, where the lens's canvas lies, and what the glass shader is given on a frame. */

import { reachOfLens, type LensGlass } from './lens-look.ts'
import { AROUND_SCALE, type Rgb } from './look.ts'
import { textureWindow, type Box } from './mapping.ts'
import type { Region } from './render-job.ts'
import { TAB_BAR, type TabBarFrame, type TabBarSize } from './tab-bar-motion.ts'
import { TAB_BAR_SHADER } from './tab-bar-shader.ts'
import { disabled, tabsOf } from './tabs-dom.ts'

/** The pill reaches this far past its tab at each side, and ends this far from the bar's edge (px). */
export const PILL_OVER = 4
/** The lens's canvas past the bar: at its sides, above it, and below it for its shadow (px). */
const PAD = { x: 32, top: 20, bottom: 44 }
/** The lens is shaded as tabs' lens is when it is open: this share of the shader's first lens. */
const SHADE = (80 * 1.35) / 120
/** From here on the lens covers what is under it, and the tabs read as unchosen around it. */
export const COVERS = 0.25
/** Lower than this it is not drawn. */
export const SHOWS = 0.002

export type BarSize = { w: number; h: number }

/** The bar and its tabs' resting pills, as they are laid out. */
export const measureBar = (root: HTMLElement): TabBarSize => ({
  w: root.offsetWidth,
  h: root.offsetHeight,
  slots: tabsOf(root).map((tab) => ({
    x: tab.offsetLeft + tab.offsetWidth / 2,
    w: tab.offsetWidth + 2 * PILL_OVER,
    off: disabled(tab),
  })),
})

/** The lens's canvas from the bar's corner (px). */
export const canvasOf = ({ w, h }: BarSize): Box => ({
  x: -PAD.x,
  y: -PAD.top,
  width: w + 2 * PAD.x,
  height: h + PAD.top + PAD.bottom,
})

/** The selection's height on this frame, as a pill or a lens (px). */
export const heightOf = ({ lens }: TabBarFrame, h: number): number => (h - 2 * PILL_OVER + lens.grow) * lens.sy

/** What the lens is drawn from on one frame, apart from its motion. */
export type BarScene = {
  size: BarSize
  /** The bar's glass: its canvas from the bar's corner, as it is laid out (px). */
  glass: Box
  /** The resting pill's colour and its alpha, and the colour the bar sits on. */
  pill: readonly [number, number, number, number]
  surface: Rgb
  dark: boolean
  dpr: number
  /** The rim light's lean and the light under a press (pose.ts), from the lens's centre (px). */
  light: Pick<LensGlass, 'lightDir' | 'lightMix' | 'light'>
}

/** The lens as the glass shader takes it. */
export function lensOf(frame: TabBarFrame, scene: BarScene): LensGlass {
  const { bar, lens, up, size: raised } = frame
  const { size, glass, pill, surface } = scene
  // Designed for a lens 120 units tall over an option of 80.
  const unit = (size.h - 2 * PILL_OVER) / 80
  const cx = PAD.x + lens.x
  const cy = PAD.top + size.h / 2
  const hx = lens.w / 2
  const hy = heightOf(frame, size.h) / 2
  // The bar's glass undoes the bar's stretch, about the bar's centre: so does its picture here.
  const middle = PAD.x + size.w / 2
  const left = middle + (glass.x - size.w / 2) / bar.sx
  const top = cy + (glass.y - size.h / 2) / bar.sy
  return {
    unit,
    dpr: scene.dpr,
    cx,
    cy,
    hx,
    hy,
    radius: 999,
    bevel: 62 * SHADE,
    band: 0,
    strength: Math.max(up, 1e-4),
    refract: 0,
    magnify: 0,
    dispersion: 0,
    blurCenter: 0,
    blurEdge: 0,
    frost: 0,
    shadow: 0.12,
    shadowSoftness: 34 * SHADE,
    shadowOffset: 22 * SHADE,
    color: surface,
    surface,
    reflectionHeight: size.h,
    ...scene.light,
    glow: undefined,
    own: {
      shader: TAB_BAR_SHADER,
      values: {
        uTab: [Math.max(up, 1e-4), raised, 1 + TAB_BAR.magnify * raised, scene.dark ? 1 : 0],
        uBarBox: [left / unit, top / unit, glass.width / bar.sx / unit, glass.height / bar.sy / unit],
        uPill: [cx / unit, cy / unit, hx / unit, hy / unit],
        uPillColor: [pill[0], pill[1], pill[2], pill[3] * (1 - up)],
      },
    },
  }
}

/** Where the lens is on screen, for a bar whose layout box (moved, not stretched) is at `left`, `top`. */
export const centreOf = (
  { bar, lens }: TabBarFrame,
  size: BarSize,
  left: number,
  top: number,
): { x: number; y: number } => ({
  x: left + size.w / 2 + (lens.x - size.w / 2) * bar.sx,
  y: top + size.h / 2,
})

/** What the lens's canvas shows of the page behind the bar, and what lies around it for its rim; null where that is nothing. */
export function regionsOf(
  { bar }: TabBarFrame,
  size: BarSize,
  view: { left: number; top: number; box: Box; content: Box },
): { back: Region; around: Region } | null {
  const canvas = canvasOf(size)
  const reach = reachOfLens(size.h)
  /** A box of the bar's own px, on screen: the bar is stretched about its centre, and what is on it with it. */
  const region = (x: number, y: number, width: number, height: number): Region | null => {
    const at = {
      x: view.left + size.w / 2 + (x - size.w / 2) * bar.sx,
      y: view.top + size.h / 2 + (y - size.h / 2) * bar.sy,
      width: width * bar.sx,
      height: height * bar.sy,
    }
    const where = textureWindow(at, view.box, view.content)
    return where === null ? null : { ...where, width, height }
  }
  const step = (length: number): number => Math.max(2, Math.ceil((length + 2 * reach) * AROUND_SCALE)) / AROUND_SCALE
  const back = region(canvas.x, canvas.y, canvas.width, canvas.height)
  const around = region(canvas.x - reach, canvas.y - reach, step(canvas.width), step(canvas.height))
  return back === null || around === null ? null : { back, around }
}
