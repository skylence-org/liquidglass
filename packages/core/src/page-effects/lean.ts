/*!
 * Ported from Liquid Glass UI's glass-gather.ts (github.com/bilalgursen/liquid-glass, ce60ac1), itself
 * ported from GlimmScope, the page effect of glimm (glimm.dev, Noman Ijaz). MIT License, Copyright (c)
 * 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/**
 * The page leans in towards a point and ripples (Liquid Glass UI's glass-gather.ts): a picture of
 * the page (page-picture) is drawn over it, read further out near the point, so the page there is
 * drawn in towards it and softens in a ring around it; a crest can run out of the point after.
 * The picture shows only where it moves the page by a fifth of a pixel or more: everywhere else,
 * and before and after, the page itself shows.
 *
 * Drawn by the webgl2 tier's one renderer (borrow.ts, reached through internal.ts) on the glass's
 * frame loop, and copied into one canvas over the field. One lean at a time: a second takes over
 * from the first where the first had the page, the first staying on the page until the second's
 * picture is in and its field goes on in its place. A scroll or a new size ends it, as the picture
 * is of the page where it was.
 * Under reduced motion nothing moves: the ring of haze alone comes and goes.
 */

import type { Renderer } from '../webgl.ts'
import { core as coreOf, type Core } from './hook.ts'
import { clamp, DEEPEST, fieldAt, gathering, type Drive } from './lean-math.ts'
import { LeanPass } from './lean-pass.ts'
import { Run, type GatherOptions } from './lean-run.ts'

export type { GatherOptions } from './lean-run.ts'

export type PageLean = {
  /** How far in the page is, and how soft the ring around the point is (0 to 1; as far as the page is in, when left out). 1 is as far as a gather takes the page; up to 2 is further in still. */
  lean: (gather: number, haze?: number) => void
  /** The crest of the ripple, on its caller's clock: how far out of the point it is, as a share of the field (0 to 1), and how strong (0: none; 1: a gather's own). */
  ripple: (along: number, strength: number) => void
  /** The picture is not taken again from here on: the page under it is about to change. */
  still: () => void
  /** The field is taken away at once, with its picture and its texture. */
  end: () => void
  /** The field itself, for a caller that has to place it among layers of its own. */
  canvas: HTMLCanvasElement
  /** Settles once the picture of the page is in and the field is on the page (true), or the lean ended first (false). */
  ready: Promise<boolean>
}

/** The lean's program of each renderer (null: it does not link there). */
const passes = new WeakMap<Renderer, LeanPass | null>()

function passOf(core: Core, renderer: Renderer): LeanPass | null {
  if (passes.has(renderer)) return passes.get(renderer) ?? null
  const pass = core.borrow(document, renderer, (gl) => LeanPass.create(gl, core.fit))
  passes.set(renderer, pass)
  // A context lost takes the program with it: made again on the next lean.
  renderer.onContext(() => {
    passes.delete(renderer)
  })
  return pass
}

/** The lean whose field is on the page. */
let onPage: Run | null = null
/** The lean asked for last that is not on the page yet (its picture is not in): one at a time, a newer one ends it. */
let pending: Run | null = null

/** Whether the page can lean here and now: on a page that shows, with WebGL2 (the glass's renderer) and the lean's program. */
export function canGather(): boolean {
  const core = coreOf()
  if (core === null || typeof window === 'undefined' || document.hidden) return false
  const renderer = core.acquire(document, window)
  if (renderer === null) return false
  const can = passOf(core, renderer) !== null
  core.release(document, window)
  return can
}

/** A lean of the page around `point`, on these frames; null where nothing was started. */
function play(point: { x: number; y: number }, options: GatherOptions, drive: Drive, fixed: () => boolean): Run | null {
  const core = coreOf()
  if (core === null || typeof window === 'undefined' || document.hidden) return null
  const field = fieldAt(point, { width: window.innerWidth, height: window.innerHeight }, options.span, options.above)
  if (field === null) return null
  const renderer = core.acquire(document, window)
  if (renderer === null) return null
  const pass = passOf(core, renderer)
  if (pass === null) {
    core.release(document, window)
    return null
  }
  // A lean with nothing on the page yet has nothing to take over: a newer one ends it at once. The lean on the page stays until the new field takes its place.
  pending?.end()
  const run: Run = new Run({
    core,
    win: window,
    renderer,
    pass,
    field,
    point,
    options,
    drive,
    fixed,
    // The field goes on the page: how far in the page is now is read, the lean that had it is taken away, all in one task.
    begin: () => {
      const from = onPage?.gather ?? 0
      onPage?.end()
      onPage = run
      pending = null
      return from
    },
    ended: () => {
      core.release(document, window)
      if (onPage === run) onPage = null
      if (pending === run) pending = null
    },
  })
  pending = run
  return run
}

/**
 * Gathers the page towards a point of the viewport (CSS px), then lets it go while a crest runs
 * out of it. Its clock starts once the picture of the page is in. Returns what ends it at once,
 * or null when nothing was started (no WebGL2, a hidden page, a field too small).
 */
export function gatherPage(point: { x: number; y: number }, options: GatherOptions = {}): (() => void) | null {
  return play(point, options, gathering(), () => false)?.end ?? null
}

/**
 * The lean alone, for as long as its caller says and as far: for a page that waits on something
 * it was asked for, where the caller keeps the time (on the glass's frame, as this draws there).
 * No ripple follows unless its caller runs one (`ripple`). It starts flat, and ends on a scroll or
 * a new size as a gather does. Null when nothing was started.
 */
export function leanPage(point: { x: number; y: number }, options: GatherOptions = {}): PageLean | null {
  let gather = 0
  let haze = 0
  let front = 0
  let ring = 0
  let fixed = false
  const run = play(
    point,
    options,
    (_t, _from, reach) => ({ gather, haze, front: front * reach, ring }),
    () => fixed,
  )
  if (run === null) return null
  const { end, canvas, ready } = run
  return {
    lean: (to, soft = to) => {
      gather = clamp(to, 0, DEEPEST)
      haze = clamp(soft)
    },
    ripple: (along, strength) => {
      front = clamp(along)
      ring = clamp(strength, 0, DEEPEST)
    },
    still: () => {
      fixed = true
    },
    end,
    canvas,
    ready,
  }
}
