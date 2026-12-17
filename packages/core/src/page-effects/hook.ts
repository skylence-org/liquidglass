/**
 * What the page effects reach of core, read from the global object (internal.ts): core's own
 * entry puts it there, and the effects import nothing of core's that would show as a name on its
 * entry. `borrow` is the effects' own (borrow.ts), on core's surfaces.
 */

import type { Internal } from '../internal.ts'
import type { Renderer } from '../webgl.ts'
import { borrow } from './borrow.ts'

export type Core = Internal & {
  /** Runs `draw` on the context and surface of `renderer` with every bit of GL state put back after (borrow.ts). */
  borrow: <T>(
    doc: Document,
    renderer: Renderer,
    draw: (gl: WebGL2RenderingContext, surface: Parameters<Parameters<typeof borrow>[3]>[1]) => T,
  ) => T | null
}

// The same key as internal.ts: a symbol of the registry, so that two copies of this file and core meet.
const KEY = Symbol.for('@skylence-ai/liquidglass/internal')

const isInternal = (value: unknown): value is Internal =>
  typeof value === 'object' && value !== null && 'surfaces' in value && 'acquire' in value

const made = new WeakMap<Internal, Core>()

/** Core's pieces, null where core has not loaded. */
export function core(): Core | null {
  const found: unknown = Reflect.get(globalThis, KEY)
  if (!isInternal(found)) return null
  let own = made.get(found)
  if (own === undefined) {
    own = { ...found, borrow: (doc, renderer, draw) => borrow(found.surfaces, doc, renderer, draw) }
    made.set(found, own)
  }
  return own
}
