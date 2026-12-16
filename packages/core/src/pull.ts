/*!
 * Ported from Liquid Glass UI's engine (github.com/bilalgursen/liquid-glass, ce60ac1). MIT License,
 * Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in glass-shader.ts. The motion of the pull
 * and its numbers (PULL) are, by its own account, those of Glass HQ's liquid-glass 0.0.2
 * (github.com/Glass-HQ/liquid-glass), MIT License.
 */

/**
 * Glass that a held pointer pulls after itself, as Liquid Glass UI's buttons are: press it, drag
 * away, and it follows a little way through a rubber band, stretches along the pull and thins
 * across it, then swings back like gel when let go. It moves and stretches its element (CSS
 * `translate` and `scale`, content included); the glass undoes the stretch on its canvas and draws
 * it itself (pose.ts). As plain state and arithmetic: who holds it and where is interaction.ts's.
 */

import { clamp, stepSpring, type Spring } from './motion.ts'

/**
 * PULL, as Liquid Glass UI's engine has it. Glass whose longer side is at most `smallUntil` px is
 * small: it follows the pointer from the point it was pressed at, at most `smallReach +
 * smallReachPerPx ×` its longer side. Larger glass moves only once the pointer is past its edge, by
 * how far past, at most `reach + reachPerPx ×` its longer side and `reachMax`. The band stiffens at
 * `resistance` (a scroll view's). Following the pointer takes `follow + followPerPx ×` the longer
 * side seconds, without bounce; let go, it is back in about `release` seconds, overshooting like gel
 * (`releaseBounce`). It stretches along each axis by `stretch ×` the pull over its size that way,
 * plus `stretchPerSpeed ×` the pull's speed and `stretchPerDrift ×` the speed its place on the page
 * moves at (px/s), at most `smallStretchMax` (small glass) or `stretchMax`, and thins across by the
 * square root of that. The drift speed is smoothed in at `driftIn` while held and dies out at
 * `driftOut` (per second).
 */
export const PULL = {
  smallUntil: 72,
  smallReach: 4,
  smallReachPerPx: 0.15,
  reach: 3,
  reachPerPx: 0.04,
  reachMax: 10,
  resistance: 0.55,
  follow: 0.18,
  followPerPx: 5e-4,
  release: 0.5,
  releaseBounce: 0.42,
  stretch: 0.5,
  stretchPerSpeed: 7e-5,
  stretchPerDrift: 5e-5,
  smallStretchMax: 0.2,
  stretchMax: 0.12,
  driftIn: 12,
  driftOut: 10,
}

/** A rubber band: a short pull follows almost one to one, a long one nears `limit` and never reaches it. */
export function rubberBand(offset: number, limit: number, resistance = 0.55): number {
  if (!(limit > 0)) return 0
  return Math.sign(offset) * limit * (1 - 1 / ((Math.abs(offset) * resistance) / limit + 1))
}

/** The most a pull stretches glass this size: room its canvas keeps while it is stretched. */
export function mostStretch(width: number, height: number): number {
  return Math.max(width, height) <= PULL.smallUntil ? PULL.smallStretchMax : PULL.stretchMax
}

/** The pointer that holds the glass: where it pressed, where it is, where the glass rested then and last frame. */
type Hold = {
  id: number
  x: number
  y: number
  nowX: number
  nowY: number
  cx: number
  cy: number
  lastX: number
  lastY: number
  size: number
}

/** What a frame writes on the element: its `translate` and `scale` ('' for none). */
export type Pulled = { translate: string; scale: string; moving: boolean }

/** The pull of one glass. */
export class Pull {
  /** How far the glass has come after the pointer, each way (px). */
  readonly x: Spring = { x: 0, v: 0 }
  readonly y: Spring = { x: 0, v: 0 }
  by: Hold | null = null
  /** How fast the glass's own place on the page moves while held (px/s, smoothed). */
  driftX = 0
  driftY = 0
  /** The element's own CSS `translate` (a centring class), which the pull adds to. */
  #own: string[] | null = null
  /** What the last frame wrote. */
  #moved = ''
  #scaled = ''
  /** How the last frame stretched the element along each axis (1: not at all). */
  stretch: [number, number] = [1, 1]

  /** A pointer presses the glass: it holds it from here, from `rect` (its box on screen now). */
  hold(element: HTMLElement, pointer: { id: number; x: number; y: number }): void {
    /** A pointer presses the glass: it holds it from here. */
    if (this.#moved === '') {
      const own = element.ownerDocument.defaultView?.getComputedStyle(element).translate ?? ''
      this.#own = own === '' || own === 'none' ? null : own.split(' ')
    }
    const at = this.#rest(element)
    this.by = {
      id: pointer.id,
      x: pointer.x,
      y: pointer.y,
      nowX: pointer.x,
      nowY: pointer.y,
      cx: at.x,
      cy: at.y,
      lastX: at.x,
      lastY: at.y,
      size: Math.max(element.offsetWidth, element.offsetHeight),
    }
    this.driftX = this.driftY = 0
  }

  /** The holding pointer moved. True when it is this glass's. */
  move(id: number, x: number, y: number): boolean {
    if (this.by?.id !== id) return false
    this.by.nowX = x
    this.by.nowY = y
    return true
  }

  /** A pointer is up. True when it held this glass, which is let go. */
  release(id: number): boolean {
    if (this.by?.id !== id) return false
    this.by = null
    return true
  }

  /** Back to rest at once, held by nothing (the glass is not drawn). */
  reset(): void {
    this.x.x = this.x.v = this.y.x = this.y.v = this.driftX = this.driftY = 0
    this.by = null
    this.stretch = [1, 1]
    this.#moved = this.#scaled = ''
  }

  /**
   * Advances the pull by `dt` seconds, for glass whose own scale (its swell) is `grow`: what its
   * element's `translate` and `scale` are on this frame, and whether it still moves. A frame that
   * changes them is still a moving one: the next frame draws them at rest. Under reduced motion
   * (`still`) it stays where it rests.
   */
  step(element: HTMLElement, dt: number, still: boolean, grow: number): Pulled {
    let stretch: [number, number] = [1, 1]
    let moving = false
    if (still) {
      this.x.x = this.x.v = this.y.x = this.y.v = this.driftX = this.driftY = 0
    } else if (this.#busy()) {
      ;({ stretch, moving } = this.#follow(element, dt))
    }
    const [sx, sy] = stretch
    const on = Math.abs(this.x.x) > 0.01 || Math.abs(this.y.x) > 0.01
    const px = `${this.x.x.toFixed(3)}px`
    const py = `${this.y.x.toFixed(3)}px`
    const own = this.#own
    const moved = own === null ? `${px} ${py}` : `calc(${own[0]} + ${px}) calc(${own[1] ?? '0px'} + ${py})`
    const translate = on ? moved : ''
    const even = Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4
    const scale = even ? (grow === 1 ? '' : grow.toFixed(4)) : `${(grow * sx).toFixed(5)} ${(grow * sy).toFixed(5)}`
    if (translate !== this.#moved || scale !== this.#scaled) moving = true
    this.#moved = translate
    this.#scaled = scale
    this.stretch = even ? [1, 1] : [sx, sy]
    return { translate, scale, moving }
  }

  /** Held, or not yet at rest. */
  #busy(): boolean {
    return (
      this.by !== null ||
      this.x.x !== 0 ||
      this.y.x !== 0 ||
      this.x.v !== 0 ||
      this.y.v !== 0 ||
      this.driftX !== 0 ||
      this.driftY !== 0
    )
  }

  /** The springs follow the pointer that holds the glass, or swing back to rest: the stretch this gives, and whether it moves. */
  #follow(element: HTMLElement, dt: number): { stretch: [number, number]; moving: boolean } {
    const w = Math.max(element.offsetWidth, 1)
    const h = Math.max(element.offsetHeight, 1)
    const small = Math.max(w, h) <= PULL.smallUntil
    const by = this.by
    const [tx, ty] = by === null ? this.#drift(dt) : this.#pulled(element, by, dt)
    const spring =
      by === null
        ? { omega: (2 * Math.PI) / PULL.release, zeta: 1 - PULL.releaseBounce }
        : { omega: (2 * Math.PI) / (PULL.follow + PULL.followPerPx * by.size), zeta: 1 }
    const mx = stepSpring(this.x, tx, spring, dt)
    const my = stepSpring(this.y, ty, spring, dt)
    const most = small ? PULL.smallStretchMax : PULL.stretchMax
    const along = (pull: Spring, length: number, drift: number): number =>
      Math.min(
        most,
        (PULL.stretch * Math.abs(pull.x)) / length +
          PULL.stretchPerSpeed * Math.abs(pull.v) +
          PULL.stretchPerDrift * Math.abs(drift),
      )
    const kx = along(this.x, w, this.driftX)
    const ky = along(this.y, h, this.driftY)
    return {
      stretch: [(1 + kx) / Math.sqrt(1 + ky), (1 + ky) / Math.sqrt(1 + kx)],
      moving: by !== null || mx || my || this.driftX !== 0 || this.driftY !== 0,
    }
  }

  /** Held: where the pull takes the glass (through the rubber band), and how fast its place on the page drifts. */
  #pulled(element: HTMLElement, by: Hold, dt: number): [number, number] {
    const w = Math.max(element.offsetWidth, 1)
    const h = Math.max(element.offsetHeight, 1)
    const size = Math.max(w, h)
    const small = size <= PULL.smallUntil
    const at = this.#rest(element)
    // Small glass: how far the pointer has gone since the press. Larger: how far past the edge it is.
    const dx = small ? by.nowX - by.x - (at.x - by.cx) : by.nowX - clamp(by.nowX, at.x - w / 2, at.x + w / 2)
    const dy = small ? by.nowY - by.y - (at.y - by.cy) : by.nowY - clamp(by.nowY, at.y - h / 2, at.y + h / 2)
    const limit = small
      ? PULL.smallReach + PULL.smallReachPerPx * size
      : Math.min(PULL.reachMax, PULL.reach + PULL.reachPerPx * size)
    if (dt > 0) {
      this.driftX += ((at.x - by.lastX) / dt - this.driftX) * Math.min(1, dt * PULL.driftIn)
      this.driftY += ((at.y - by.lastY) / dt - this.driftY) * Math.min(1, dt * PULL.driftIn)
    }
    by.lastX = at.x
    by.lastY = at.y
    return [rubberBand(dx, limit, PULL.resistance), rubberBand(dy, limit, PULL.resistance)]
  }

  /** Let go: the drift dies out, and the glass goes back to rest. */
  #drift(dt: number): [number, number] {
    this.driftX = Math.abs(this.driftX) < 1 ? 0 : this.driftX * Math.exp(-dt * PULL.driftOut)
    this.driftY = Math.abs(this.driftY) < 1 ? 0 : this.driftY * Math.exp(-dt * PULL.driftOut)
    return [0, 0]
  }

  /** The centre of the glass on screen where it rests, without the pull. */
  #rest(element: HTMLElement): { x: number; y: number } {
    const r = element.getBoundingClientRect()
    return { x: r.left + r.width / 2 - this.x.x, y: r.top + r.height / 2 - this.y.x }
  }
}
