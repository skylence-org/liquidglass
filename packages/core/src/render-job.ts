import type { LookInput } from './look.ts'
import type { Box } from './mapping.ts'

/** What a glass can refract: an image or a canvas on the page, or an ImageData (taken as a picture of the viewport). */
export type BackdropSource = HTMLImageElement | HTMLCanvasElement | ImageData

/** A part of the page to picture: where it lies in the backdrop (texture coordinates) and its size in CSS px. */
export type Region = { window: Box; visible: Box; width: number; height: number }

/** A glass's frame: what lies under its canvas, what surrounds it, its look (tinted: neither; a card: no surroundings). */
export type RenderJob = {
  back?: Region | undefined
  around?: Region | undefined
  /** The picture `around` windows into, where it is not the one `back` windows into (a slide's mirror: the page around its track, painted by itself). */
  aroundSource?: HTMLCanvasElement | undefined
  /** A lens's second picture, of what rides on the glass (its own canvas, which no other glass reads): drawn over the glass, where it is frosted. */
  front?: { source: HTMLCanvasElement; region: Region } | undefined
  look: LookInput
  whole?: boolean
}

/** 'failed': the GPU would not take the backdrop (larger than it can hold, out of memory). 'pending': half of a large backdrop is in. */
export type RenderResult = 'drawn' | 'tainted' | 'failed' | 'lost' | 'pending'
