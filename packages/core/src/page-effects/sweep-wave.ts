/*!
 * Ported from Liquid Glass UI's glass-sweep.ts (github.com/bilalgursen/liquid-glass, ce60ac1): the turn of
 * a page behind a wave, after glimm (glimm.dev, Noman Ijaz) and Distortion Waves (Jakub Antalik). MIT
 * License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in NOTICE.
 */

/**
 * The wave crosses the screen (Jakub Antalik's Distortion Waves, MIT: wave-model.ts and wave-renderer.ts,
 * taken whole): a front that bends and blurs the page as it passes, colour on the front and left on the
 * edges of the screen, and particles thrown out ahead. The wave has a WebGL2 context of its own, made as
 * a sweep begins and given back as it ends, one at a time (the glass's own context is the shared
 * renderer's, and is not touched). What a whole page needs that a card of his package does not:
 *   - his package shows its second view from a picture until the front has left, then swaps. A page is
 *     turned inside a view transition instead: the browser holds the old page over the new one, and that
 *     picture is cut along a line a little behind the front, every frame. So the new page is the page
 *     itself, live, right behind the wave, and the old one the browser's own picture ahead of it; the
 *     wave's canvas owns only what it bends, blurs or colours in between;
 *   - the two pictures the lens reads are the page picture's (page-picture), the old page before the
 *     transition and the new one once its pictures are up (a frame inside the update callback never comes:
 *     the browser holds the screen still while it waits for it);
 *   - his wave draws the screen in towards its source before it leaves; that is left on (a sweep that
 *     has no lean of its own, as a ring from a button or a front from an edge);
 *   - a band `from` a side: his wave goes up from the bottom or across from the left. From the top or
 *     the right it is the same wave in a mirror: the pictures are drawn mirrored and the canvas is turned over.
 */

import { createPagePicture, type PagePicture, type PagePictures } from '../page-picture/index.ts'
import { pageColour } from '../page-picture/shared.ts'
import { clamp } from './lean-math.ts'
import {
  bringBack,
  bringCss,
  FREEZE,
  PATIENCE,
  handOn,
  ignore,
  INPUT,
  Pressed,
  rename,
  state,
  newSweep,
  unname,
  SKIPPED,
  BAND,
  FLAG,
  KEPT,
} from './sweep-dom.ts'
import { ease, onLight, paletteOf, wait } from './sweep-numbers.ts'
import { drive, type TurnArgs } from './sweep-turn.ts'
import {
  COVER_ZONE,
  defaultStyle,
  duration,
  lightStyle,
  makeParticles,
  newFront,
  particleAt,
  rimLumps,
  waveFront,
  type Front,
  type Particle,
  type Rect,
  type Spot,
  type WaveStyle,
  type WaveType,
} from './wave-model.ts'
import { WaveRenderer, type DotBuffer } from './wave-renderer.ts'

/** The wave's own context, its canvas and the two pictures of the page it reads. */
export type Wave = {
  canvas: HTMLCanvasElement
  renderer: WaveRenderer
  pictures: [HTMLCanvasElement, HTMLCanvasElement]
  /** Where the old page is cut, written every frame (a stylesheet of its own, taken out with the wave). */
  sheet: HTMLStyleElement
  cut: CSSStyleRule | null
}

/** The screen the wave was tuned on: a point is as many CSS px as this screen is larger. */
const PHONE = 393 * 852
/** The most pixels a picture of the page is taken at. */
const MOST = 9_000_000
const OVERLAY = 'position:fixed;left:0;top:0;z-index:2147483000;pointer-events:none;margin:0'

/** The wave's context, canvas and pictures; null where there is no WebGL2. One at a time: a sweep gives it back as it ends. */
export function openWave(doc: Document): Wave | null {
  const canvas = doc.createElement('canvas')
  const renderer = new WaveRenderer(canvas, { alpha: true })
  if (!renderer.ok) return null
  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute(SKIPPED, '')
  canvas.setAttribute(BAND, '')
  canvas.dataset['sweepWave'] = ''
  canvas.style.cssText = OVERLAY
  const picture = (): HTMLCanvasElement => doc.createElement('canvas')
  bringCss(doc)
  return { canvas, renderer, pictures: [picture(), picture()], ...openCut(doc) }
}

/** The stylesheet the old page's cut is written in, on the page. */
function openCut(doc: Document): Pick<Wave, 'sheet' | 'cut'> {
  const sheet = doc.createElement('style')
  sheet.dataset['sweepCut'] = ''
  doc.head.append(sheet)
  let cut: CSSStyleRule | null = null
  try {
    sheet.sheet?.insertRule('html[data-sweep]::view-transition-old(root) {}', 0)
    const rule = sheet.sheet?.cssRules[0]
    if (rule instanceof CSSStyleRule) cut = rule
  } catch {
    cut = null
  }
  return { sheet, cut }
}

/** The wave's context is given back (lost on purpose, so that none is left behind), its canvases taken out. */
function closeWave(wave: Wave): void {
  wave.renderer.dispose()
  const gl = wave.canvas.getContext('webgl2')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  wave.canvas.remove()
  wave.sheet.remove()
  for (const picture of wave.pictures) picture.remove()
}

type Phase = 'waiting' | 'turn' | 'run'

export class WaveTurn {
  readonly #a: TurnArgs
  readonly #w: Wave
  readonly #pressed: Pressed
  readonly #pictures: PagePictures
  readonly #flipX: boolean
  readonly #flipY: boolean
  readonly #k: number
  readonly #vw: number
  readonly #vh: number
  readonly #style: WaveStyle
  readonly #light: boolean
  readonly #total: number
  readonly #particles: Particle[]
  readonly #dots: DotBuffer
  readonly #front: Front = newFront()
  readonly #spot: Spot = { x: 0, y: 0, a: 0 }
  readonly #src: Rect
  readonly #over: DOMRect | null
  readonly #farthest: number
  readonly #bs: number
  readonly #pw: number
  readonly #ph: number
  /** How far behind the front the canvas keeps the new page's picture: past where the old page is cut, however the front is bent. */
  readonly #release: number
  readonly #unnamed = new Set<Element>()
  readonly #offs: (() => void)[] = []
  #phase: Phase = 'waiting'
  #runAt = 0
  #transition: ViewTransition | null = null
  #keptFade: Animation | null = null
  /** Both pages are in the wave: the old one ahead of the front, the new one behind it. Not so: the wave bends the page that is there. */
  #two = false
  /** The sweep's transition was skipped: `change` started one of its own, or the browser gave none. */
  #skipped = false
  #ended = false
  /** `change` has been called (inside the transition, or, for a turn that ended first, by `end` once its work settled), and must not be again. */
  #called = false
  /** Which sweep this is: a newer one, on the screen or played since, supersedes what an ended turn still has to do. */
  readonly #generation = newSweep()
  /** The work failed: the page is let go as it is, and nothing turns it. */
  #failed = false
  #stop: (() => void) | null = null

  constructor(args: TurnArgs, wave: Wave) {
    this.#a = args
    this.#w = wave
    const { point, keep, under, work, S, from, colors } = args
    this.#pressed = new Pressed(keep)
    this.#pictures = createPagePicture({ skip: (el) => el.hasAttribute(SKIPPED) || el === keep })
    const W = innerWidth
    const H = innerHeight
    // The wave of this turn. His goes up from the bottom or across from the left: from the top or the right it is that one in a mirror.
    const ring = from === 'center'
    const type: WaveType = ring ? 'center' : from === 'left' || from === 'right' ? 'horizontal' : 'vertical'
    this.#flipX = from === 'right'
    this.#flipY = from === 'top'
    const k = clamp(Math.sqrt((W * H) / PHONE), 0.6, 2.2)
    this.#k = k
    this.#vw = W / k
    this.#vh = H / k
    const base = defaultStyle(type)
    for (const [key, v] of Object.entries(S.wave))
      if (typeof v === 'number' && Number.isFinite(v)) Reflect.set(base, key, v)
    base.palette = paletteOf(colors, S.palette)
    base.cornerRadius = 0
    // The hairline and the particles grow with the square root of the scale: a screen twice the size wants a firmer line, not one twice as thick.
    base.hairlineWidth /= Math.sqrt(k)
    base.particleSize /= Math.sqrt(k)
    // On a light page the wave takes his look for a light surface (lightStyle, and uLight in the shader), by his rule: the luminance of the page's own colour.
    this.#light = onLight(pageColour(document, window))
    this.#style = this.#light ? lightStyle(base) : base
    this.#total = duration(this.#style)
    this.#particles = makeParticles(this.#style)
    this.#dots = { data: new Float32Array(this.#particles.length * 3), count: 0 }
    this.#release = COVER_ZONE + this.#style.swell + 12
    // Where it leaves from, in the wave's own (mirrored) screen: a ring from under what was pressed, a front from the edge of the screen, in line with the point.
    this.#over = ring && under?.isConnected === true ? under.getBoundingClientRect() : null
    const over = this.#over
    this.#farthest =
      over === null
        ? 0
        : Math.max(
            ...[over.left, over.right].flatMap((x) =>
              [over.top, over.bottom].map((y) =>
                Math.hypot(x - (over.left + over.width / 2), y - (over.top + over.height / 2)),
              ),
            ),
          )
    const px = this.#flipX ? W - point.x : point.x
    const py = this.#flipY ? H - point.y : point.y
    let css: Rect
    if (ring)
      css =
        over !== null && over.width > 0
          ? { x: over.left, y: over.top, w: over.width, h: over.height }
          : { x: px - 29 * k, y: py - 29 * k, w: 58 * k, h: 58 * k }
    else if (type === 'horizontal') {
      // From a side it leaves along the whole of that edge, top to bottom.
      const long = H - 48 * k
      css = { x: -20 * k, y: (H - long) / 2, w: 40 * k, h: long }
    } else {
      // From the top or the bottom too: the whole of that edge, side to side.
      const long = W - 48 * k
      css = { x: (W - long) / 2, y: H - 20 * k, w: long, h: 40 * k }
    }
    this.#src = { x: css.x / k, y: css.y / k, w: css.w / k, h: css.h / k }
    // The pictures the lens reads: the viewport, as the page is in it now.
    this.#bs = Math.min(2, devicePixelRatio || 1, Math.sqrt(MOST / (W * H)))
    this.#pw = Math.max(1, Math.round(W * this.#bs))
    this.#ph = Math.max(1, Math.round(H * this.#bs))
    const { canvas, renderer } = wave
    canvas.width = this.#pw
    canvas.height = this.#ph
    // As large as the window, scrollbars included.
    canvas.style.width = `${W}px`
    canvas.style.height = `${H}px`
    canvas.style.transform = this.#flipX || this.#flipY ? `scale(${this.#flipX ? -1 : 1}, ${this.#flipY ? -1 : 1})` : ''
    renderer.clear()
    this.#offs.push(this.#listen(document, 'visibilitychange', this.#hidden))
    // (The page is given the beat the caller asks for once the work is done.)
    Promise.resolve(work)
      .then(() => (S.beat > 0 ? wait(S.beat) : undefined))
      .then(
        () => this.#turn(),
        // The work failed: nothing turns.
        () => {
          this.#failed = true
          this.end()
        },
      )
  }

  /** The sweep ends at once, with the page as it is. */
  readonly end = (): void => {
    if (this.#ended) return
    this.#ended = true
    // A turn that ends before it has turned the page turns it all the same (the caller was told it would): once its work has settled, outside a transition.
    if (!this.#called && !this.#failed) this.#afterWork()
    this.#stop?.()
    for (const off of this.#offs) off()
    this.#transition?.skipTransition()
    this.#uncut()
    closeWave(this.#w)
    this.#pictures.dispose()
    this.#pressed.giveBack()
    // A transition that is still ending hands the page back in `settle`.
    if (this.#transition === null) state.playing = false
  }

  readonly #hidden = (): void => {
    if (document.hidden) this.end()
  }

  /** Turns the page, once. */
  #apply(): Promise<unknown> {
    this.#called = true
    return Promise.resolve().then(this.#a.change)
  }

  /** The page turns once the work is done, not before it, and not at all when the work fails (or never ends). */
  #afterWork(): void {
    Promise.resolve(this.#a.work).then(() => {
      // (A later sweep has turned the page since: this one's turn is an older page's, and does not land over it.)
      if (!this.#called && this.#generation === state.generation) this.#apply().catch(ignore)
    }, ignore)
  }

  #listen(target: EventTarget, type: string, handler: (event: Event) => void): () => void {
    target.addEventListener(type, handler)
    return () => {
      target.removeEventListener(type, handler)
    }
  }

  #uncut(): void {
    this.#w.cut?.style.removeProperty('clip-path')
  }

  async #take(): Promise<PagePicture | null> {
    try {
      return await this.#pictures.take()
    } catch {
      return null
    }
  }

  /** A picture of the page drawn into the wave's own, as large as the screen it is read at, mirrored where the wave is. */
  async #paint(which: 0 | 1, picture: PagePicture): Promise<boolean> {
    const target = this.#w.pictures[which]
    if (target.width !== this.#pw || target.height !== this.#ph) {
      target.width = this.#pw
      target.height = this.#ph
    }
    const ctx = target.getContext('2d')
    if (ctx === null) return false
    const { source } = picture
    let drawn: CanvasImageSource
    try {
      drawn = source instanceof ImageData ? await createImageBitmap(source) : source
    } catch {
      // (No picture to draw: the caller goes on without a wave.)
      return false
    }
    const [bs, W, H] = [this.#bs, innerWidth, innerHeight]
    ctx.setTransform(
      this.#flipX ? -bs : bs,
      0,
      0,
      this.#flipY ? -bs : bs,
      this.#flipX ? this.#pw : 0,
      this.#flipY ? this.#ph : 0,
    )
    ctx.globalAlpha = 1
    ctx.fillStyle = pageColour(document, window)
    ctx.fillRect(0, 0, W, H)
    ctx.drawImage(drawn, 0, 0, W, H)
    if (drawn instanceof ImageBitmap) drawn.close()
    return true
  }

  #bind(which: 0 | 1, slot: 'content' | 'revealed'): void {
    this.#w.renderer.setScreen(this.#w.pictures[which], this.#vw, this.#vh, this.#style.blur, slot)
  }

  /** What is still ahead of the wave, as a polygon of the screen: the screen, with a hole a little behind the front. */
  #ahead(): string {
    const front = this.#front
    const l = front.radius - COVER_ZONE
    if (l <= 0) return 'none'
    const [W, H, k] = [innerWidth, innerHeight, this.#k]
    const points: string[] = []
    const add = (x: number, y: number): void => {
      points.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`)
    }
    for (const [x = 0, y = 0] of [
      [-0.02, -0.02],
      [1.02, -0.02],
      [1.02, 1.02],
      [-0.02, 1.02],
      [-0.02, -0.02],
    ])
      add(x * W, y * H)
    const cs = Math.cos(front.tilt)
    const sn = Math.sin(front.tilt)
    for (let i = 0; i <= 56; i++) {
      const turn = (i / 56) * Math.PI * 2
      // The front's own shape: a circle, or one drawn out along the edge it left (its spine) and squashed.
      const qx = ((Math.cos(turn) >= 0 ? front.spine : -front.spine) + l * Math.cos(turn)) / front.squash
      const qy = l * Math.sin(turn)
      const x = (front.ox + cs * qx - sn * qy) * k
      const y = (front.oy + sn * qx + cs * qy) * k
      add(this.#flipX ? W - x : x, this.#flipY ? H - y : y)
    }
    return `polygon(evenodd, ${points.join(', ')})`
  }

  /** The old page goes: only the transition's cut keeps the new page clear of it. From here on the wave bends the new page alone. */
  #leave(): void {
    const early = this.#transition !== null && !this.#front.hasCleared
    this.#transition?.skipTransition()
    this.#pressed.giveBack()
    if (early && this.#two) {
      this.#two = false
      this.#bind(1, 'content')
    }
  }

  readonly #released = (event: Event): void => {
    this.#leave()
    if (event instanceof PointerEvent && event.isPrimary && event.button === 0) handOn(event)
  }

  /** The transition is over: its pictures have gone, and the page is the page again. */
  #settle(): void {
    this.#transition = null
    this.#keptFade?.cancel()
    this.#keptFade = null
    this.#uncut()
    for (const type of INPUT) removeEventListener(type, this.#released, true)
    document.documentElement.removeAttribute(FLAG)
    rename(this.#unnamed)
    this.#a.keep?.removeAttribute(KEPT)
    // (Ended by the browser itself while the wave ran: the old page has gone all the same.)
    if (this.#phase === 'run') this.#leave()
    if (this.#ended) state.playing = false
  }

  #run(): void {
    if (this.#ended) return
    this.#runAt = performance.now()
    this.#phase = 'run'
    this.#stop = drive(this.#a.core, this.#tick)
  }

  /** The new page is in, and the transition is about to picture it: what is the sweep's is on it, also when the document itself was swapped. */
  #bringBack(): void {
    bringBack(document, this.#w.canvas)
    if (!this.#w.sheet.isConnected) Object.assign(this.#w, openCut(document))
    document.documentElement.setAttribute(FLAG, '')
  }

  /** The wave over the page that is there, with no old page to carry: the new one took too long, or the browser gave no transition. */
  async #alone(changed: Promise<unknown>): Promise<void> {
    await Promise.race([changed.catch(ignore), wait(PATIENCE)])
    if (this.#ended) return
    this.#leave()
    this.#two = false
    bringBack(document, this.#w.canvas)
    const picture = await this.#take()
    if (this.#ended) return
    if (picture === null || !(await this.#paint(0, picture))) {
      this.end()
      return
    }
    this.#bind(0, 'content')
    requestAnimationFrame(() => {
      this.#run()
    })
  }

  /** The page is turned inside a view transition, and the wave runs once the new page's picture is in. */
  async #turn(): Promise<void> {
    if (this.#ended) return
    this.#phase = 'turn'
    const { keep } = this.#a
    const old = await this.#take()
    if (this.#ended) return
    const painted = old !== null && (await this.#paint(0, old))
    // (Ended while the picture was being made: the page has turned, and nothing is left to start.)
    if (this.#ended) return
    if (!painted) {
      // No picture of the page to bend: the page turns as it is, with no wave.
      await Promise.race([this.#apply().catch(ignore), wait(PATIENCE)])
      this.end()
      return
    }
    this.#bind(0, 'content')
    document.body.append(this.#w.canvas)
    unname(document, this.#unnamed)
    const root = document.documentElement
    root.setAttribute(FLAG, '')
    // What a ring comes out from under is a layer of its own, over the wave.
    if (this.#over !== null) keep?.setAttribute(KEPT, '')
    let changed: Promise<unknown> = Promise.resolve()
    let late = false
    const vt = document.startViewTransition(async () => {
      // (A turn that was ended before this ran has turned the page already.)
      if (!this.#called) changed = this.#apply()
      late = !(await Promise.race([
        changed.then(
          () => true,
          () => true,
        ),
        wait(FREEZE).then(() => false),
      ]))
      if (late || this.#ended) return
      if (!this.#skipped) this.#bringBack()
      unname(document, this.#unnamed)
    })
    this.#transition = vt
    void vt.finished.catch(ignore).then(() => {
      this.#settle()
    })
    vt.ready.then(
      async () => {
        if (late) {
          vt.skipTransition()
          await this.#alone(changed)
          return
        }
        await this.#ready(root)
      },
      async () => {
        this.#skipped = true
        await this.#alone(changed)
      },
    )
  }

  /** The transition's pictures are up: the new page is pictured (it is the page itself, behind them), and the wave runs. */
  async #ready(root: HTMLElement): Promise<void> {
    const fresh = await this.#take()
    if (this.#ended) return
    this.#two = fresh !== null && (await this.#paint(1, fresh))
    if (this.#ended) return
    if (this.#two) this.#bind(1, 'revealed')
    // What the ring came out from under goes once the ring has left it behind (the picture of it, that is: a new page that still has it shows it as it is).
    if (this.#over !== null) {
      try {
        this.#keptFade = root.animate(
          { opacity: [1, 0] },
          { duration: 1000, fill: 'both', easing: 'linear', pseudoElement: '::view-transition-old(sweep-keep)' },
        )
        this.#keptFade.pause()
      } catch {
        this.#keptFade = null
      }
    }
    for (const type of INPUT) addEventListener(type, this.#released, { capture: true, passive: true })
    this.#run()
  }

  readonly #tick = (): boolean => {
    if (this.#ended || !state.playing) return false
    const { renderer, cut } = this.#w
    if (renderer.lost) {
      this.end()
      return false
    }
    const style = this.#style
    const front = this.#front
    const since = performance.now() - this.#runAt
    const p = clamp(since / (this.#total * 1000))
    if (p >= 1) {
      this.end()
      return false
    }
    const [vw, vh] = [this.#vw, this.#vh]
    waveFront(p, this.#src, vw, vh, style, null, front)
    if (this.#transition !== null) {
      // Nothing of the old page is left on the screen: the transition ends. Else it is cut where the front is.
      if (front.hasCleared) this.#leave()
      else if (cut !== null) cut.style.setProperty('clip-path', this.#ahead())
      if (this.#keptFade !== null)
        this.#keptFade.currentTime =
          ease(clamp((front.radius * this.#k - this.#farthest - 24) / (0.3 * innerHeight))) * 1000
    }
    this.#particleFrame()
    renderer.setSize(vw, vh)
    renderer.setBlur(style.blur)
    renderer.render(front, style, rimLumps(p * this.#total, vw, vh, 0, style.rimPulse), this.#dots, {
      floor: 0,
      gain: 1,
      round: true,
      same: !this.#two,
      light: this.#light,
      release: this.#two ? this.#release : 0,
    })
    return true
  }

  #particleFrame(): void {
    const dots = this.#dots
    let count = 0
    for (const particle of this.#particles) {
      particleAt(particle, this.#front, this.#src, this.#style, this.#spot)
      if (this.#spot.a <= 0.002) continue
      dots.data[count * 3] = this.#spot.x
      dots.data[count * 3 + 1] = this.#spot.y
      dots.data[count * 3 + 2] = Math.floor(particle.size * 10) + Math.min(this.#spot.a, 0.999)
      count++
    }
    dots.count = count
  }
}
