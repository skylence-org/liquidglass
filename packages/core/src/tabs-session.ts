/*!
 * Ported from Liquid Glass UI's GlassLens (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-lens.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * What the lens of tabs is doing: whether it is out at all, travelling to the selected tab, held
 * under a press, apart from the selection (glass that grew out of a press on another tab, and
 * chooses nothing until the press is let go), or going back in. The pointer's part (tabs-pointer.ts)
 * and the frame's (tabs-glass.ts) call it; it keeps the state and steps it.
 */

import type { Rgb } from './look.ts'
import { Motion, stepSpring } from './motion.ts'
import { poseOf, type Cursor, type Pose } from './pose.ts'
import type { Beam } from './switch-page.ts'
import { clampGoal, nearest, type Spot } from './tabs-hit.ts'
import { Landing } from './tabs-light.ts'
import { LensState, SPRINGS, type Box } from './tabs-lens.ts'

/** A tab and where it is, from the tab list's corner. */
export type Option = Spot & { el: HTMLElement }

/** What the session asks of the glass around it. */
export type Host = {
  root: HTMLElement
  /** The next frame is due. */
  wake(): void
  /** Reduced motion: no lens is shown, the flat highlight jumps. */
  still(): boolean
  options(): Option[]
}

export class Session {
  readonly state: LensState = new LensState()
  /** The light under a press (the swell and the flash of a button are not the lens's). */
  readonly motion: Motion = new Motion()
  readonly landing: Landing = new Landing()
  readonly host: Host
  /** The selected tab: where the lens rests. */
  target: Box | null = null
  active = false
  /** The tab list is on screen. */
  visible = false
  vertical = false
  pressed = false
  /** The selection last changed by a key: the lens is there at once then, as a key is pressed often. */
  byKey = false
  /** Glass that appeared under a press on another tab, apart from the selection: nothing is chosen yet. */
  apart = false
  /** That glass going out again: the press ended and chose nothing. */
  leaving = false
  /** Where a drag has taken the lens, along the list; after `appear` the cross-axis coordinate stays where the press landed. */
  dragX: number | null = null
  dragY: number | null = null
  #wasTraveling = false

  constructor(host: Host) {
    this.host = host
  }

  /** The lens comes out, from where it rests. */
  start(): void {
    if (this.active || this.target === null) return
    this.state.place(this.target)
    this.active = true
  }

  /** The lens goes back into the flat highlight. */
  stop(): void {
    this.active = false
    this.state.reset()
    this.apart = this.leaving = false
    if (this.target !== null) this.state.place(this.target)
    const { dataset } = this.host.root
    delete dataset['glassMoving']
    delete dataset['glassTraveling']
  }

  /** Whether any light is left on the lens: it stays out for as long as that does. */
  get lit(): boolean {
    return this.landing.lit || this.motion.light.glow.x > 0.004
  }

  /**
   * The selection has moved to `next` (null: none, or too small to show). With `slide` the lens
   * travels there; without, or while it cannot (a key moved it, it is off screen, reduced motion),
   * it is there at once.
   */
  select(next: Box | null, slide: boolean): void {
    const old = this.target
    const same =
      next !== null &&
      old !== null &&
      Math.abs(next.x - old.x) < 0.5 &&
      Math.abs(next.y - old.y) < 0.5 &&
      Math.abs(next.w - old.w) < 0.5 &&
      Math.abs(next.h - old.h) < 0.5 &&
      next.r === old.r
    if (same) return
    // Glass that appeared under the press is the selection's lens from here on: it settles.
    if (this.apart) this.apart = this.leaving = false
    if (!slide || this.byKey || next === null || old === null || !this.visible || this.host.still()) {
      this.target = next
      if (this.active && !this.pressed) this.stop()
      return
    }
    this.start()
    this.target = next
    this.host.wake()
  }

  /** Glass appears under a press held on another tab, at (x, y): it grows out of the press, already clear. */
  appear(x: number, y: number): void {
    const target = this.target
    if (!this.pressed || this.active || target === null || !this.visible) return
    const all = this.host.options()
    const near = nearest(all, x, y, this.vertical)
    if (near === null) return
    this.state.place(clampGoal(this.vertical, all, near, { x, y }, target.r))
    this.state.bud.x = this.state.bud.v = 0
    this.state.press.x = 1
    this.state.press.v = 0
    this.apart = this.active = true
    this.dragX = x
    this.dragY = y
    this.host.wake()
  }

  /** The press chose nothing: the glass goes back into the point it grew from. */
  leave(): void {
    if (!this.apart || this.pressed) return
    this.leaving = true
    this.host.wake()
  }

  /** Where the lens is headed on this frame. */
  #goal(target: Box): Box {
    if (this.dragX === null && this.dragY === null) return this.apart ? this.state.here(target.r) : target
    const all = this.host.options()
    const at = { x: this.dragX ?? this.state.x.x, y: this.dragY ?? this.state.y.x }
    const near = nearest(all, at.x, at.y, this.vertical)
    return near === null ? target : clampGoal(this.vertical, all, near, at, target.r)
  }

  /** Steps the lens by `dt` seconds. True while it, or its light, still changes. */
  step(dt: number): boolean {
    const target = this.target
    if (!this.active || target === null) return false
    if (this.host.still()) {
      this.stop()
      return false
    }
    const { root } = this.host
    const dragging = this.dragX !== null || this.dragY !== null
    const goal = this.#goal(target)
    const slid = this.state.slide(goal, dragging, dt)
    // The lens stays clear until it is within 6 % of a tab's size along its axis from its target.
    const gap = Math.hypot(this.state.x.x - goal.x, this.state.y.x - goal.y)
    const traveling = !dragging && gap > (this.vertical ? target.h : target.w) * 0.06
    // A lens that arrives by itself is lit softly as it lands.
    if (this.#wasTraveling && !traveling && !this.pressed && !this.apart && !this.leaving) {
      this.landing.land(root.offsetHeight)
    }
    this.#wasTraveling = traveling
    // Glass apart from the selection stays clear, on its way out too.
    const open = this.pressed || traveling || this.apart
    if (!open || this.leaving) delete root.dataset['glassTraveling']
    else if ('glassMoving' in root.dataset) root.dataset['glassTraveling'] = ''
    const pressing = stepSpring(this.state.press, open ? 1 : 0, SPRINGS.press, dt)
    const growing = stepSpring(this.state.bud, this.leaving ? 0 : 1, SPRINGS.press, dt)
    if (this.leaving && this.state.bud.x < 0.02) {
      this.stop()
      return false
    }
    // Both on every frame: the light of a press may still fade as the lens lands.
    const fading = this.motion.step(dt, root.offsetWidth, false)
    const landing = this.landing.step(dt, false)
    const lit = fading || landing
    const moving = slid || pressing || growing
    // The lens has landed, and stays for as long as its light does: handed back to the flat
    // highlight sooner, the rest of the light would go out in one frame.
    if (!moving && !this.pressed && !this.apart && !this.lit) this.stop()
    return moving || lit
  }

  /**
   * The light of a frame for a lens `hx` × `hy` px at (`cx`, `cy`) on screen: the held pointer `beam`, when it
   * is on the lens, lights it where it landed (and stays there until it is up), and the rim leans to the mouse.
   */
  pose(
    lens: { hx: number; hy: number; cx: number; cy: number },
    beam: Beam | undefined,
    cursor: Cursor,
    surface: Rgb,
  ): Pose {
    const { hx, hy, cx, cy } = lens
    if (beam !== undefined && beam.id !== -1 && !this.motion.light.press && beam.over instanceof Node) {
      const dx = beam.x - cx
      const dy = beam.y - cy
      if (this.host.root.contains(beam.over) && Math.abs(dx) <= hx && Math.abs(dy) <= hy) this.motion.lightAt(dx, dy)
    }
    const body = {
      half: [hx, hy] as [number, number],
      room: { x: 0, top: 0, bottom: 0 },
      stretch: [1, 1] as const,
      pulled: undefined,
    }
    return poseOf(this.motion, body, surface, { dx: cursor.x - cx, dy: cursor.y - cy, mix: cursor.mix })
  }

  /** The flat highlight hides only once the lens has drawn its first frame. */
  drawn(): void {
    const { dataset } = this.host.root
    if (!this.active || 'glassMoving' in dataset) return
    dataset['glassMoving'] = ''
    dataset['glassTraveling'] = ''
  }

  /** The lens is gone (the context was lost, or the tabs are): nothing is held. */
  lost(): void {
    this.pressed = false
    this.dragX = this.dragY = null
    this.stop()
  }
}
