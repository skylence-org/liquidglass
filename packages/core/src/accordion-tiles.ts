/*!
 * The motion below is Liquid Glass UI's GlassAccordion's (github.com/bilalgursen/liquid-glass, ce60ac1:
 * glass-accordion.tsx). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts.
 */

/**
 * The tiles: a block of tiles that part to let one open. The panel's height, the space around the open
 * tile and the corners all run on one spring, written on the engine's frame. A tile at rest gives its
 * space, corners and height back to CSS (the content may wrap, or grow).
 */

import * as motion from './accordion-motion.ts'
import { has, part, px } from './accordion-parts.ts'

type Tile = {
  /** The panel's height in px: under 0 it is the space the tile gives up below. */
  height: motion.Spring
  /** Open and settled: the height is the content's own (`auto`). */
  settled: boolean
  marginTop: motion.Spring
  marginBottom: motion.Spring
  top: motion.Spring
  bottom: motion.Spring
}

const springsOf = (tile: Tile): motion.Spring[] => [
  tile.height,
  tile.marginTop,
  tile.marginBottom,
  tile.top,
  tile.bottom,
]

const FREE = [
  'marginTop',
  'marginBottom',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
] as const

export class Tiles {
  readonly #tiles = new WeakMap<HTMLElement, Tile>()

  /** Aims every tile at its rest for what is open now. `jump`: go there at once. Returns whether any moves. */
  aim(items: readonly HTMLElement[], jump: boolean): boolean {
    const open = items.map((item) => has(item, 'open'))
    let moving = false
    items.forEach((host, i) => {
      const rest = motion.restOf(open, i)
      let tile = this.#tiles.get(host)
      if (tile === undefined) {
        // A tile met for the first time is where it rests: nothing plays as the page loads.
        tile = {
          height: motion.spring(0),
          settled: open[i] === true,
          marginTop: motion.spring(rest.marginTop),
          marginBottom: motion.spring(rest.marginBottom),
          top: motion.spring(rest.top),
          bottom: motion.spring(rest.bottom),
        }
        this.#tiles.set(host, tile)
        // (A shut one has no height, also where no glass draws and no frame follows.)
        if (open[i] !== true) this.#write(host, tile)
        return
      }
      tile.marginTop.to = rest.marginTop
      tile.marginBottom.to = rest.marginBottom
      tile.top.to = rest.top
      tile.bottom.to = rest.bottom
      this.#aimHeight(host, tile, open[i] === true)
      if (jump) {
        // Its corners change by the stylesheet alone, which its glass does not hear: a style written on it, it does.
        if (tile.top.x !== tile.top.to || tile.bottom.x !== tile.bottom.to) host.style.borderTopLeftRadius = '0'
        this.#land(tile, open[i] === true)
      }
      // Before the next paint: an opening panel starts from the height it has, not from its own.
      this.#write(host, tile)
      moving ||= springsOf(tile).some((s) => s.x !== s.to || s.v !== 0)
    })
    return moving
  }

  #aimHeight(host: HTMLElement, tile: Tile, open: boolean): void {
    const panel = part(host, 'panel')
    if (open) {
      // Up to the content's height, from wherever the panel is. (An open tile at rest keeps its own.)
      const content = panel?.firstElementChild
      if (!tile.settled) tile.height.to = content instanceof HTMLElement ? content.offsetHeight : 0
      return
    }
    // A tile at rest comes down from the height it has; one caught half way turns where it is.
    if (tile.settled) {
      tile.height.x = panel?.offsetHeight ?? 0
      tile.height.v = 0
      tile.settled = false
    }
    tile.height.to = 0
  }

  #land(tile: Tile, open: boolean): void {
    for (const s of springsOf(tile)) {
      s.x = s.to
      s.v = 0
    }
    if (open) tile.settled = true
  }

  /** Writes a tile as its springs have it. A tile at rest gives its space and corners back to CSS. */
  #write(host: HTMLElement, tile: Tile): void {
    const style = host.style
    const edges = [tile.marginTop, tile.marginBottom, tile.top, tile.bottom].some((s) => s.x !== s.to)
    if (edges) {
      const top = px(Math.max(0, tile.top.x))
      const bottom = px(Math.max(0, tile.bottom.x))
      style.marginTop = px(tile.marginTop.x)
      style.marginBottom = px(tile.marginBottom.x)
      style.borderTopLeftRadius = style.borderTopRightRadius = top
      style.borderBottomLeftRadius = style.borderBottomRightRadius = bottom
    } else {
      this.rest(host)
    }
    const panel = part(host, 'panel')
    if (panel !== null) {
      // A height cannot go under nothing: what is left over pulls the tile's own end up instead.
      panel.style.height = tile.settled ? '' : px(Math.max(0, tile.height.x))
      panel.style.marginBottom = tile.settled || tile.height.x >= 0 ? '' : px(tile.height.x)
    }
  }

  /** The tile's space and corners, given back to CSS. */
  rest(host: HTMLElement): void {
    for (const property of FREE) host.style[property] = ''
  }

  /** One frame of the springs, `dt` seconds on. Returns whether any still moves. */
  step(items: readonly HTMLElement[], dt: number, feel: { k: number; c: number }): boolean {
    let moving = false
    for (const host of items) {
      const tile = this.#tiles.get(host)
      if (tile === undefined) continue
      const height = motion.step(tile.height, feel.k, feel.c, dt)
      const edges = [tile.marginTop, tile.marginBottom, tile.top, tile.bottom]
        .map((s) => motion.step(s, feel.k, feel.c, dt))
        .some(Boolean)
      // Open and at rest: the content keeps its own height from here (it may wrap, or grow).
      if (!height && tile.height.to > 0 && !tile.settled) tile.settled = true
      this.#write(host, tile)
      moving ||= height || edges
    }
    return moving
  }

  /** The panel's own height and space, given back to CSS. */
  clear(host: HTMLElement): void {
    this.rest(host)
    const panel = part(host, 'panel')
    if (panel !== null) {
      panel.style.height = ''
      panel.style.marginBottom = ''
    }
  }
}
