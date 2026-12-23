/*!
 * The options and the markup of Liquid Glass UI's GlassSlideToConfirm (github.com/bilalgursen/liquid-glass,
 * ce60ac1: glass-slide-to-confirm.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full
 * notice in switch-shader.ts.
 */

/**
 * What a slide to confirm is asked for, and the parts it is made of (built once into the element,
 * taken out again on `destroy`). glass.css lays them out (`data-glass-slide-confirm`).
 */

import { lerp } from './motion.ts'
import type { SlideState } from './slide-motion.ts'

export type SlideSize = 'sm' | 'md' | 'lg' | 'xl'

export type GlassSlideToConfirmOptions = {
  /** Runs once the thumb reaches the end. Return a promise to stay pending until it settles. */
  onConfirm: () => unknown
  /** Called when `onConfirm` throws or rejects; the thumb springs back to the start. */
  onConfirmError?: ((error: unknown) => void) | undefined
  /** Written beside the spinner while `onConfirm` runs. */
  pendingLabel?: string | undefined
  /** Written beside the check once it succeeds. */
  successLabel?: string | undefined
  /** Replaces the instruction after a failure, until the next slide. */
  errorLabel?: string | undefined
  /** Share of the track the thumb must pass before letting go confirms. The end itself confirms without letting go. Default 0.9. */
  threshold?: number | undefined
  /** Milliseconds after a success before the track opens again. 0 (the default) stays confirmed. */
  resetAfter?: number | undefined
  /** Nudge the thumb every few seconds until it has been touched, to show that it moves. Default true. */
  hint?: boolean | undefined
  /** The label is dim and a band of light crosses it again and again. false leaves the label plain. Default true. */
  shimmer?: boolean | undefined
  /** The track's height: `sm` 40, `md` 48 (the default), `lg` 56 or `xl` 96 px. */
  size?: SlideSize | undefined
  /** The fill the thumb pulls behind it, and the success: a hex, rgb() or named colour. Default the kit's blue, #3291FF. */
  color?: string | undefined
  /** The text and icon colour on the fill. Default white. */
  ink?: string | undefined
  /** false leaves the track bare: the thumb pulls no fill behind it, and `color` colours the success alone. Default true. */
  fill?: boolean | undefined
  /** The held thumb's rim mirrors the page around the track: a colourful neighbour lights the rim that faces it, and the icon glows. Default false. */
  mirror?: boolean | undefined
  /** Disables the slide: it cannot be moved or focused, and reads as disabled. */
  disabled?: boolean | undefined
  /** The thumb's idle icon (default: a chevron). It fades to the check instead of bending into it. */
  icon?: Node | undefined
  /** The highest tier to use: `webgl2` (the default) or `css`. */
  tier?: 'css' | 'webgl2' | undefined
}

export type SlideDefaults = { threshold: number; resetAfter: number; hint: boolean; shimmer: boolean; fill: boolean }
export const DEFAULTS: SlideDefaults = { threshold: 0.9, resetAfter: 0, hint: true, shimmer: true, fill: true }

/** The idle nudge: the thumb's speed, in thumb widths per second. */
export const NUDGE_BY = 8
/** Milliseconds between two idle nudges. */
export const HINT_EVERY = 4200
/** The label's shimmer: its band reaches `spread` px per letter to either side of its middle, crossing every `seconds`; the label and its mask move against each other by `reach` % of the label's width. */
export const SHIMMER = { seconds: 2, spread: 2, reach: 75 }

const SVG = 'http://www.w3.org/2000/svg'
/** The thumb's mark is one stroke of three points: a chevron at 0, a check at 1. */
const CHEVRON = [9.5, 5.5, 16, 12, 9.5, 18.5]
const CHECK = [4.5, 12.75, 10.5, 18.75, 19.5, 5.25]
export const markPath = (k: number): string => {
  const p = CHEVRON.map((from, i) => +lerp(from, CHECK[i] ?? from, k).toFixed(2))
  return `M${p[0]} ${p[1]}L${p[2]} ${p[3]}L${p[4]} ${p[5]}`
}

/** Every part of the markup, by name. */
export type Parts = {
  input: HTMLInputElement
  track: HTMLElement
  bed: HTMLElement
  done: HTMLElement
  status: HTMLElement
  statusText: HTMLElement
  label: HTMLElement
  /** The label's dim text, and (shimmer) its lit twin under a band mask. */
  band: HTMLElement | null
  fill: HTMLElement
  copy: HTMLElement
  thumb: HTMLElement
  disc: HTMLElement
  mark: HTMLElement
  glyph: HTMLElement
  ink: SVGPathElement | null
  spinner: HTMLElement
  /** The spinner's arc. It has `data-glass-spin`, which turns it, only while the spinner shows (slide-write.ts). */
  spin: SVGElement
  check: HTMLElement
  checkPath: SVGPathElement
  live: HTMLElement
}

function part(doc: Document, name: string, text?: string): HTMLElement {
  const el = doc.createElement('span')
  el.dataset['glassSlide'] = name
  if (text !== undefined) el.textContent = text
  return el
}

/** A part made inside `parent`. */
const span = (doc: Document, name: string, parent: HTMLElement, text?: string): HTMLElement => {
  const el = part(doc, name, text)
  parent.append(el)
  return el
}

function svgOf(doc: Document, width: string, d: string): { svg: SVGElement; path: SVGPathElement } {
  const svg = doc.createElementNS(SVG, 'svg')
  const look = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'stroke-width': width,
  }
  for (const [k, v] of Object.entries(look)) svg.setAttribute(k, v)
  const path = doc.createElementNS(SVG, 'path')
  path.setAttribute('d', d)
  svg.append(path)
  return { svg, path }
}

/** The label's words: plain text, or (shimmer) the dim text with its lit twin under the band's mask. */
function labelOf(doc: Document, label: HTMLElement, text: string, shimmer: boolean): HTMLElement | null {
  label.replaceChildren()
  if (!shimmer) {
    span(doc, 'words', label, text)
    return null
  }
  const wrap = span(doc, 'words', label)
  span(doc, 'dim', wrap, text)
  const band = span(doc, 'band', wrap)
  span(doc, 'lit', band, text)
  band.style.setProperty('--glass-slide-letters', String(text.length))
  return band
}

/** The native slider the keys and the accessibility tree talk to: unseen, and the only thing that takes focus. */
function inputOf(doc: Document, text: string, disabled: boolean): HTMLInputElement {
  const input = doc.createElement('input')
  input.type = 'range'
  input.min = '0'
  input.max = '100'
  input.step = '1'
  input.value = '0'
  input.disabled = disabled
  input.setAttribute('aria-label', text)
  input.dataset['glassSlide'] = 'input'
  return input
}

type ThumbParts = Pick<Parts, 'thumb' | 'disc' | 'mark' | 'glyph' | 'ink' | 'spinner' | 'spin' | 'check' | 'checkPath'>

/** The thumb: the disc, the mark (chevron or your icon), the spinner and the check. */
function thumbOf(doc: Document, icon: Node | undefined): ThumbParts {
  const thumb = part(doc, 'thumb')
  thumb.setAttribute('aria-hidden', 'true')
  const disc = span(doc, 'disc', thumb)
  const mark = span(doc, 'mark', thumb)
  const glyph = span(doc, 'glyph', mark)
  let ink: SVGPathElement | null = null
  if (icon === undefined) {
    const chevron = svgOf(doc, '2.25', markPath(0))
    chevron.path.dataset['glassSlide'] = 'ink'
    ink = chevron.path
    glyph.append(chevron.svg)
  } else glyph.append(icon)
  const spinner = span(doc, 'spinner', thumb)
  const spin = svgOf(doc, '2.5', 'M21 12a9 9 0 1 1-6.22-8.56').svg
  spinner.append(spin)
  const check = span(doc, 'check', thumb)
  const checked = svgOf(doc, icon === undefined ? '2.25' : '2.5', markPath(1))
  check.append(checked.svg)
  return { thumb, disc, mark, glyph, ink, spinner, spin, check, checkPath: checked.path }
}

/** Builds the markup into `element` (its own text is the instruction) and gives its parts. */
export function buildParts(
  element: HTMLElement,
  text: string,
  options: GlassSlideToConfirmOptions,
  shimmer: boolean,
): Parts {
  const doc = element.ownerDocument
  const input = inputOf(doc, text, options.disabled === true)
  const track = part(doc, 'track')
  track.setAttribute('aria-hidden', 'true')
  const bed = span(doc, 'bed', track)
  const done = span(doc, 'done', track)
  const status = span(doc, 'status', track)
  const statusText = span(doc, 'status-text', status)
  const label = part(doc, 'label')
  label.setAttribute('aria-hidden', 'true')
  const band = labelOf(doc, label, text, shimmer)
  const fill = part(doc, 'fill')
  fill.setAttribute('aria-hidden', 'true')
  const copy = span(doc, 'copy', fill, text)
  const thumb = thumbOf(doc, options.icon)
  const live = part(doc, 'live')
  live.setAttribute('role', 'status')
  element.replaceChildren(input, track, label, fill, thumb.thumb, live)
  return { input, track, bed, done, status, statusText, label, band, fill, copy, live, ...thumb }
}

/** Writes the instruction into the label and its copy on the fill (a new band when it shimmers). */
export function writeText(parts: Parts, text: string, shimmer: boolean): void {
  parts.band = labelOf(parts.label.ownerDocument, parts.label, text, shimmer)
  parts.copy.textContent = text
  parts.input.setAttribute('aria-label', text)
}

/** Writes the status beside the thumb; once the slide has been used it rises from a soft blur. */
export function showStatus(parts: Parts, text: string, animate: boolean): void {
  const swap = parts.statusText.ownerDocument.createElement('span')
  swap.textContent = text
  if (animate) swap.dataset['glassIn'] = ''
  parts.statusText.replaceChildren(swap)
}

/** What the instruction and the status read in this state. */
export const statusOf = (state: SlideState, o: GlassSlideToConfirmOptions): string =>
  state === 'pending' ? (o.pendingLabel ?? '') : state === 'success' ? (o.successLabel ?? '') : ''
