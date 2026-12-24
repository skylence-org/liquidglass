/*!
 * Ported from Liquid Glass UI's GlassSlideToConfirm and engine (github.com/bilalgursen/liquid-glass,
 * ce60ac1). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts.
 */

/** What a frame of a slide's glass thumb is drawn from, and its look on that frame (slide-look.ts). */

import { pressOn, type Pressable } from './interaction.ts'
import type { Region, RenderJob } from './render-job.ts'
import type { Cursor } from './pose.ts'
import type { LookInput, Rgb } from './look.ts'
import { clamp, lerp, type Motion } from './motion.ts'
import { poseOf } from './pose.ts'
import { HALO } from './slide-flash.ts'
import { slideHeight, type SlideLook } from './slide-look.ts'
import { SWELL, type Geometry, type Slide, type SlideState } from './slide-motion.ts'
import { OVERFLOW, type Frame } from './slide-shape.ts'
import { resolveRgba } from './styles.ts'

export type Room = { x: number; right: number; top: number; bottom: number }

/** What a frame of the glass is drawn from. */
export type GlassFrame = {
  slide: Slide
  geo: Geometry
  frame: Frame
  state: SlideState
  input: 'none' | 'drag' | 'hold' | 'keys'
  fill: boolean
  /** The track beneath the thumb has changed since the last frame: its picture is painted again. */
  repaint: boolean
}

/** The colours the thumb is drawn in: its own, the fill's (a success takes it) and the surface's. */
export type Colours = { color: Rgb; fill: Rgb; surface: Rgb }

/** The room the canvas keeps beyond that, once the slide has ended: for the success light, which fades over some 70 px. */
const SPILL = 72

/** What the track scrolls in, the page or a box of it, and whether that runs on to the left. */
export type Scroller = { box: HTMLElement; page: boolean; rtl: boolean }

export function scrollerOf(root: HTMLElement): Scroller {
  const { body, documentElement } = root.ownerDocument
  let at = root.parentElement
  while (at !== null && at !== body && getComputedStyle(at).overflowX === 'visible') at = at.parentElement
  const box = at === null || at === body ? documentElement : at
  return { box, page: box === documentElement, rtl: getComputedStyle(at ?? body).direction === 'rtl' }
}

/** How far a canvas may reach past each side of the track. */
export type Space = { left: number; right: number }

function spaceOf({ box, page, rtl }: Scroller, track: DOMRect): Space {
  const from = page ? 0 : box.getBoundingClientRect().left + box.clientLeft
  const [left, right] = [track.left - from, from + box.clientWidth - track.right]
  return rtl ? { left, right: Infinity } : { left: Infinity, right }
}

/** Where the track lies on a frame: its box on screen and the space around it. Read before the frame is written: after it the page would be laid out for the reading. */
export class Ground {
  box: DOMRect = new DOMRect()
  space: Space = { left: 0, right: 0 }
  #scroller: Scroller | null = null

  read(root: HTMLElement): void {
    this.box = root.getBoundingClientRect()
    this.#scroller ??= scrollerOf(root)
    this.space = spaceOf(this.#scroller, this.box)
  }

  /** What the track scrolls in may be another box now. */
  forget(): void {
    this.#scroller = null
  }
}

/**
 * The room the canvas keeps around the track: for the swollen thumb, its shadow, and (after a success) its light.
 * On the side it scrolls on to it keeps no more than there is up to that edge (`space`): nothing past it can be seen,
 * and a canvas that reached there would give the page, or the box, more to scroll.
 */
export function roomOf(d: number, state: SlideState, space: Space): Room {
  const spill = state === 'idle' ? 0 : SPILL
  const x = Math.round(d * 0.75 + 12) + OVERFLOW + spill
  const upTo = (edge: number): number => Math.max(0, Math.min(x, Math.floor(edge)))
  return {
    x: upTo(space.left),
    right: upTo(space.right),
    top: Math.round(d * 0.3 + 6) + spill,
    bottom: Math.round(d * 1.1 + 8) + spill,
  }
}

/** Lays a canvas of this size over the track, its room around it. */
export function layOut({ style }: HTMLCanvasElement, room: Room, width: number, height: number): void {
  style.left = `${-room.x}px`
  style.top = `${-room.top}px`
  style.width = `${width}px`
  style.height = `${height}px`
}

const rgbOf = (value: string, doc: Document): Rgb => {
  const [r, g, b] = resolveRgba(value, doc)
  return [r, g, b]
}

/** The colour of the nearest ancestor that paints one, else the page's own (the surface the track sits on). */
function surfaceOf(element: Element | null, doc: Document): Rgb {
  for (let at = element; at !== null; at = at.parentElement) {
    const [r, g, b, a] = resolveRgba(getComputedStyle(at).backgroundColor, doc)
    if (a > 0.01) return [r, g, b]
  }
  return getComputedStyle(doc.documentElement).colorScheme.includes('dark') ? [0, 0, 0] : [1, 1, 1]
}

/** The thumb's colours as the page has them now. */
export function coloursOf(root: HTMLElement, disc: HTMLElement, done: HTMLElement): Colours {
  const doc = root.ownerDocument
  return {
    color: rgbOf(getComputedStyle(disc).backgroundColor, doc),
    fill: rgbOf(getComputedStyle(done).backgroundColor, doc),
    surface: surfaceOf(root.parentElement, doc),
  }
}

/** What a look is made from besides the frame. */
export type Making = {
  g: GlassFrame
  room: Room
  dpr: number
  /** The track's box on screen. */
  box: DOMRect
  colours: Colours
  cursor: Cursor
  motion: Motion
  pressable: Pressable
  glow: readonly [number, number, number, number] | undefined
  /** With `mirror` and once its picture is taken: the page around the track, as the rim mirrors it. */
  around?: SlideLook['around']
}

/** The look of the thumb on this frame, and whether the light under a press has just come on. */
export function lookOf(m: Making): { look: LookInput; relit: boolean } {
  const { geo, frame, slide } = m.g
  const { room, motion, colours, glow } = m
  const d = geo.d
  const swell = (d / 2) * (1 + SWELL * clamp(slide.press.x, -0.12, 1.15))
  const half: [number, number] = [swell * frame.stretch[0], swell * frame.stretch[1]]
  const cx = room.x + geo.pad + frame.shown + d / 2
  const cy = room.top + geo.height / 2
  const centre = { x: m.box.left + cx - room.x, y: m.box.top + cy - room.top }
  const press = pressOn(m.pressable, centre)
  const relit = press !== null && !motion.light.press && Math.abs(press.dx) <= half[0] && Math.abs(press.dy) <= half[1]
  if (relit) motion.lightAt(press.dx, press.dy)
  const tall = slideHeight(d)
  const body = { half, room, stretch: [1, 1] as const, pulled: undefined }
  const toCursor = { dx: m.cursor.x - centre.x, dy: m.cursor.y - centre.y, mix: m.cursor.mix }
  const pose = {
    ...poseOf(motion, body, colours.surface, toCursor),
    press: clamp(slide.press.x),
    glow,
    room: {
      x: room.x,
      right: room.right,
      top: room.top,
      bottom: geo.height + room.top + room.bottom - tall - room.top,
    },
  }
  const mix = clamp(frame.dissolve)
  const colour: Rgb = [
    lerp(colours.color[0], colours.fill[0], mix),
    lerp(colours.color[1], colours.fill[1], mix),
    lerp(colours.color[2], colours.fill[2], mix),
  ]
  const thumb = { cx, cy, color: colour, halo: glow === undefined ? 0 : HALO, around: m.around }
  return {
    look: { width: geo.width, height: tall, dpr: m.dpr, radius: 999, surface: colours.surface, pose, slide: thumb },
    relit,
  }
}

/** The strip of the canvas that the track's picture covers, all of its height, in device px. */
export type Strip = { left: number; width: number }

/**
 * How far from the thumb's centre its glass reads the track, in thumb diameters: the thumb at its largest (swollen,
 * popped and stretched, 0.77), and past its edge the blur (at most a mip level of 4 on the largest thumb, read a texel
 * and a half away: 0.3).
 */
const READS = 1.3

/** The strip a thumb at `cx` (CSS px from the canvas's left) can read, of a canvas `width` device px wide. Its width does not change as the thumb moves, so its picture keeps its buffer. */
export function stripOf(cx: number, d: number, dpr: number, width: number): Strip {
  const wide = Math.min(width, Math.ceil(2 * READS * d * dpr))
  return { left: Math.min(width - wide, Math.max(0, Math.round(cx * dpr - wide / 2))), width: wide }
}

/** What the renderer draws: the track's picture beneath the thumb (`strip`), and (with `mirror`) the page around it, a picture of its own. */
export function jobOf(
  look: LookInput,
  width: number,
  height: number,
  strip: Strip,
  around: Making['around'],
  source: HTMLCanvasElement,
): RenderJob {
  const whole = { x: 0, y: 0, width: 1, height: 1 }
  const region = (w: number, h: number): Region => ({ window: whole, visible: whole, width: w, height: h })
  const beneath = { x: -strip.left / strip.width, y: 0, width: Math.round(width * look.dpr) / strip.width, height: 1 }
  const job: RenderJob = { back: { ...region(width, height), window: beneath }, look }
  if (around !== undefined) Object.assign(job, { around: region(around.width, around.height), aroundSource: source })
  return job
}
