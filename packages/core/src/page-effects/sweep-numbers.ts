/*!
 * Ported from Liquid Glass UI's glass-sweep.ts (github.com/bilalgursen/liquid-glass, ce60ac1): the turn of
 * a page behind a wave, after glimm (glimm.dev, Noman Ijaz) and Distortion Waves (Jakub Antalik). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/**
 * The numbers of a sweep and the small pieces its two looks share: the turn's options, the wave's
 * palette, the curves. See sweep.ts for what a sweep is.
 */

import type { WaveStyle, Palette, RGB } from './wave-model.ts'
import { clamp } from './lean-math.ts'

export type SweepFrom = 'top' | 'bottom' | 'left' | 'right' | 'center'
export const FROM: readonly SweepFrom[] = ['top', 'bottom', 'left', 'right', 'center']
/** What crosses the screen once the page has been struck: the wave. `band` is the band that plays where there is no WebGL2, and for a turn drawn as glimm's own (a theme switch). */
export type SweepLook = 'wave' | 'band'
/** Any of the wave's own numbers (wave-model.ts), over the defaults of its type. Lengths are in points: they grow with the screen. */
export type SweepWave = Partial<Omit<WaveStyle, 'type' | 'palette' | 'cornerRadius'>>
type Triplet = readonly [number, number, number]
/** A cosine palette, a + b × cos(2π(c × t + d)), a triplet each. */
export type CosinePalette = { a: Triplet; b: Triplet; c: Triplet; d: Triplet }

/**
 * The turn. Times in ms: `gather` is how long the page takes to lean in while the work runs (and
 * the least the work is given), `snap` how long the rest of the way takes once it is done, `release`
 * how long the page takes to let go, `run` how long the band travels, `ramp` how long it takes to come up
 * to strength. `hold` is how far in the page leans while it waits and `strike` how far in the blow takes
 * it once the work is done (1 is as far as a gather takes the page; up to 2 is further in), `beat` how
 * long the blow waits once the work is done, `peek` how far along its travel the band waits. The blow
 * lands as the band leaves: a crest runs out of the point through the old page, `ripple` strong and
 * `rippleRun` ms to the end of the field. The band: `tight` is how narrow it is (higher is narrower),
 * `curve` how far its ends trail its middle (a share of the screen's height), `alpha` its strength at
 * the crest, `brightness` its colour on a light page and `dim` on a dark one, `swell` the highlights on the
 * crest, `palette` the cosine palette. `colors` is four colours of your own (hex), deep, vivid, light, pale,
 * in place of the palette (`null` keeps it); `wake`, `line`, `dots`, `tones`, `edge` and `linger` shape the band
 * that has them. `soft` is how wide the old page runs into the new one under a band from a side, in
 * half-widths of the band either side of its crest (0: it is cut along the crest), `dusk` how much the
 * rest of the page darkens while it leans in (0 to 1). `look` is what crosses the screen: `wave`, or `band`.
 * `wave` is the wave's own numbers, and `letGo` how long the page takes to let go of its lean as the wave
 * leaves (ms). `drag` is how far in a page is leaned by the time a slide that pulls it (`pullPage`) is at the end of
 * its track, `dragCurve` how late in the pull that comes (1: evenly) and `dragHaze` how soft the ring is by then.
 * `sink` is how much of the lean what was pressed takes part in: at 1 it shrinks towards the point as the page
 * there does, at 0 it stays as it is.
 */
export type SweepNumbers = {
  look: SweepLook
  wave: SweepWave
  letGo: number
  drag: number
  dragCurve: number
  dragHaze: number
  sink: number
  from: SweepFrom
  colors: readonly string[] | null
  edge: number
  tones: number
  soft: number
  dusk: number
  wake: number
  line: number
  dots: number
  linger: number
  gather: number
  hold: number
  strike: number
  beat: number
  snap: number
  ripple: number
  rippleRun: number
  release: number
  run: number
  ramp: number
  peek: number
  tight: number
  curve: number
  alpha: number
  brightness: number
  dim: number
  swell: number
  palette: CosinePalette
}

export const SWEEP: SweepNumbers = {
  look: 'wave',
  wave: {},
  letGo: 240,
  drag: 0.2,
  dragCurve: 3,
  dragHaze: 1,
  sink: 0,
  from: 'top',
  colors: null,
  edge: 0,
  tones: 1,
  soft: 0,
  dusk: 0,
  wake: 600,
  line: 30,
  dots: 0.5,
  linger: 0.5,
  gather: 1500,
  hold: 1.35,
  strike: 1.8,
  beat: 0,
  snap: 700,
  ripple: 1,
  rippleRun: 900,
  release: 1200,
  run: 1700,
  ramp: 140,
  peek: 0.08,
  tight: 15,
  curve: 0.4,
  alpha: 1.1,
  brightness: 1.8,
  dim: 1.8,
  swell: 0.3,
  palette: {
    a: [0.3868, 0.4775, 0.9051],
    b: [0.3987, 0.2431, 0.0931],
    c: [0.5, 0.5, 0.5],
    d: [0.4333, 0.0268, 0.7671],
  },
}

/**
 * The turn of the original's landing page (its src/site/landing-turn.ts, 64e8148), over `SWEEP`: a ring out of what was
 * pressed, which goes in with the page (`sink`), a beat before the blow, and for a band an edge of its own.
 */
export const LANDING_TURN: Partial<SweepNumbers> & { from: SweepFrom } = {
  from: 'center',
  edge: 30,
  tones: 0.15,
  linger: 0.3,
  sink: 1,
  beat: 380,
}

export const ease = (t: number): number => t * t * (3 - 2 * t)
/** A blow: fastest as it starts, slowing as it lands. */
export const land = (t: number): number => 1 - (1 - t) ** 3
/** A hex colour as the shader takes it. */
export function rgb(hex: string): Triplet {
  const h = hex.replace('#', '')
  const n = Number.parseInt(h.length === 3 ? h.replaceAll(/./gu, '$&$&') : h, 16) || 0
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}
export const wait = (ms: number): Promise<void> =>
  new Promise<void>((done) => {
    setTimeout(done, ms)
  })

const rgb255 = (hex: string): RGB => {
  const [r, g, b] = rgb(hex)
  return [r * 255, g * 255, b * 255]
}
const blend = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/**
 * The wave's colours. Four of your own are read as the band read them (deep, vivid, light, pale):
 * the wave runs through them, the pale one rides ahead of the front and the deep one trails it.
 * Without them, the palette, read at seven places.
 */
export function paletteOf(colors: readonly string[] | null, pal: CosinePalette): Palette {
  if (colors !== null) {
    const [deep, vivid, light, pale] = [0, 1, 2, 3].map((i) => rgb255(colors[i % colors.length] ?? '#000'))
    if (deep === undefined || vivid === undefined || light === undefined || pale === undefined)
      throw new TypeError('sweep: four colours')
    return {
      colors: [vivid, light, deep, pale, vivid, blend(light, pale, 0.5), blend(vivid, deep, 0.5)],
      ahead: pale,
      behind: deep,
    }
  }
  const at = (t: number): RGB => {
    const [r = 0, g = 0, b = 0] = [0, 1, 2].map(
      (i) =>
        clamp((pal.a[i] ?? 0) + (pal.b[i] ?? 0) * Math.cos(2 * Math.PI * ((pal.c[i] ?? 0) * t + (pal.d[i] ?? 0)))) *
        255,
    )
    return [r, g, b]
  }
  return {
    colors: [0, 1, 2, 3, 4, 5, 6].map((i) => at(i / 7)),
    ahead: blend(at(0.2), [255, 255, 255], 0.45),
    behind: blend(at(0.7), [0, 0, 0], 0.3),
  }
}

const lin = (x: number): number => {
  const v = x / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

let swatch: CanvasRenderingContext2D | null = null
/**
 * Whether a colour is a light surface: Distortion Waves' own rule (onLightSurface in its capture.ts).
 * The colour is read off a canvas of one pixel that is never in the page.
 */
export function onLight(css: string): boolean {
  if (swatch === null) {
    const made = document.createElement('canvas')
    made.width = made.height = 1
    swatch = made.getContext('2d', { willReadFrequently: true })
  }
  if (swatch === null) return false
  swatch.clearRect(0, 0, 1, 1)
  swatch.fillStyle = css
  swatch.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = swatch.getImageData(0, 0, 1, 1).data
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) > 0.3
}
