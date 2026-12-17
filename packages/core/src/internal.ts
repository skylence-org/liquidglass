/**
 * @internal What a page effect (page-effects/) reaches of core: the webgl2 tier's one renderer and
 * the pieces that go with it. Not part of the public API and not an export of any entry: core puts
 * it on the global object under a symbol of the registry when it loads (index.ts), and an effect
 * reads it from there (page-effects/hook.ts), so that an `import *` of a bundle shows no names
 * that are not the API.
 *
 * The key carries a version: raise it (here and in page-effects/hook.ts) whenever `Internal`
 * changes, so that a copy of core with another shape is never read as this one.
 */

import type { acquire, release } from './canvas.ts'
import type { parseRadius } from './displacement.ts'
import type { loopOf } from './frames.ts'
import type { fit, surfaces } from './surface.ts'

export type Internal = {
  acquire: typeof acquire
  release: typeof release
  fit: typeof fit
  loopOf: typeof loopOf
  parseRadius: typeof parseRadius
  /** The surface and context of each document's renderer. */
  surfaces: typeof surfaces
}

const KEY = Symbol.for('@skylence-ai/liquidglass/internal@1')

/** The first core of this version to load keeps it (each copy of core has a renderer of its own). */
export function provide(hook: Internal): void {
  if (Reflect.get(globalThis, KEY) === undefined) Reflect.set(globalThis, KEY, hook)
}
