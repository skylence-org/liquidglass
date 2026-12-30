import {
  acquire,
  Around,
  canvasBox,
  echoes,
  glassCanvas,
  hearBackdrop,
  listen,
  naturalSize,
  place,
  redrawn,
  regionsOf,
  release,
  type BackdropOptions,
} from './canvas.ts'
import { followCss } from './css-motion.ts'
import { Droplet } from './droplet.ts'
import { FieldDriver } from './field.ts'
import { loopOf, type FrameLoop, type Ticker } from './frames.ts'
import { guestOn, openTo, type Host, type Part, type Seen } from './guest.ts'
import { interact, type Pressable } from './interaction.ts'
import { roomFor, toneOf, type LookInput } from './look.ts'
import { Motion } from './motion.ts'
import { pressedPose, stepGlass, type Pose } from './pose.ts'
import { noteSwell, type Swell } from './position.ts'
import { lightMiddle } from './pulse.ts'
import { Pull } from './pull.ts'
import { observe, StyleCache, watchFades, watchTheme } from './styles.ts'
import { TintedColour } from './tinted.ts'
import type { BackdropSource, Renderer, RenderJob, RenderResult } from './webgl.ts'

/** A glass measured on a frame: `relit` and `recoloured` ask for the next one. */
type Measured = Omit<Seen, 'look'> & { look: LookInput | null; relit: boolean; recoloured: boolean }

type Frame = { result: RenderResult | 'empty' | 'same'; relit: boolean; recoloured: boolean }

/**
 * The webgl2 tier on one glass: a canvas inside the glass, drawn from the backdrop behind it and
 * redrawn when the page scrolls or resizes, CSS moves the glass, the glass or the backdrop changes
 * size, or an image loads. Without a backdrop (`source` null) the glass is tinted: drawn in the
 * element's own background colour (tinted.ts), from its look alone. Interactive glass also swells
 * under a hover and a press, lights up under a press, and may follow a pointer that holds it, on
 * the window's frame loop, and stops asking for frames once it rests. Returns what takes it off, or
 * null (no WebGL2).
 */
export function attachBackdrop(
  element: HTMLElement,
  source: BackdropSource | null,
  options: BackdropOptions,
): (() => void) | null {
  const doc = element.ownerDocument
  const win = doc.defaultView
  const renderer = win === null ? null : acquire(doc, win)
  if (win === null || renderer === null) return null
  const glass = new BackdropGlass(element, source, options, renderer, win)
  return () => {
    glass.detach()
    release(doc, win)
  }
}

class BackdropGlass {
  readonly #element: HTMLElement
  readonly #source: BackdropSource | null
  readonly #options: BackdropOptions
  readonly #renderer: Renderer
  readonly #win: Window
  readonly #canvas: HTMLCanvasElement
  readonly #loop: FrameLoop
  readonly #styles: StyleCache
  readonly #pressable: Pressable | null
  readonly #tinted: TintedColour | null
  readonly #watched: { stop: () => void; quiet: () => void }
  readonly #offs: (() => void)[]
  /** The backdrop's pixels changed (a load, a live frame, a context back): the next frame is drawn even if it reads the same. */
  #stale = true
  /** Its pixels changed, and not as an echo of glass in it: the frame that shows them is told of (`redrawn`). */
  #news = false
  #refused = false
  #shown: boolean | null = null
  /** What the canvas shows: the frame last drawn, as its job. */
  #last = ''
  /** The CSS translate and scale last written on the glass. */
  #moved = ''
  #scaled = ''
  #bent = ''
  readonly #around = new Around()
  /** Field glass: its droplets and its look (field.ts). */
  readonly #field: FieldDriver | null
  /** Button glass with a droplet beside it (droplet.ts), and whether the host has the markup for one now. */
  readonly #droplet: Droplet | null
  #hasDroplet = false
  /** Whether the host has a droplet's element among its children (null: not looked for since they changed), and is on screen. */
  #drop: boolean | null = null
  #visible = true
  /** What a guest had this glass do ahead of its frame. */
  #ahead: { seen: Measured; moving: boolean } | null = null
  /** What this glass does for a guest (guest.ts). */
  readonly #host: Host = {
    seen: () => {
      if (this.#renderer.lost || this.#refused || !this.#element.isConnected) return null
      const seen = this.#look()
      return seen.look === null ? null : { ...seen, look: seen.look }
    },
    ahead: (dt) => {
      if (this.#renderer.lost || this.#refused || !this.#element.isConnected) return null
      const moving = this.#step(dt)
      const seen = this.#look()
      this.#ahead = { seen, moving }
      return seen.look === null ? null : { ...seen, look: seen.look }
    },
    wake: () => {
      this.#wake()
    },
    quiet: () => {
      this.#watched.quiet()
    },
    nod: () => {
      this.#pressable?.motion.playNod()
      this.#wake()
    },
    light: (left) => {
      // (Under a press, or just after one, it is lit already.)
      if (this.#pressable !== null && this.#pressable.motion.flash.glow.x < 0.08) lightMiddle(this.#pressable, left)
      this.#wake()
    },
  }

  constructor(
    element: HTMLElement,
    source: BackdropSource | null,
    options: BackdropOptions,
    renderer: Renderer,
    win: Window,
  ) {
    this.#element = element
    this.#source = source
    this.#options = options
    this.#renderer = renderer
    this.#win = win
    this.#canvas = glassCanvas(element)
    this.#loop = loopOf(win)
    this.#styles = new StyleCache(element, source, win)
    this.#tinted = source === null ? new TintedColour() : null
    this.#field = options.field === null ? null : new FieldDriver(options.field)
    this.#droplet = options.droplet && options.interactive ? new Droplet() : null
    this.#pressable = options.interactive
      ? {
          element,
          motion: new Motion(),
          pull: options.pull ? new Pull() : null,
          wake: this.#wake,
          surface: options.card !== null || this.#field !== null || options.badge,
          badge: options.badge,
          ...(this.#field === null ? {} : { leans: true }),
          // A hover may bring tinted glass a colour of its own.
          ...(source === null ? { hovered: this.#repainted } : {}),
        }
      : null
    options.onGlass(this.#pressable)
    this.#watched = observe(element, source, this.#styles, this.#wake, this.#changed, () => {
      this.#drop = null
    })
    this.#offs = this.#listen()
    this.#schedule()
  }

  /** Hears what changes the glass's frame. Returns what stops each. */
  #listen(): (() => void)[] {
    const offs = [
      openTo(this.#element, this.#host),
      listen(this.#win, 'resize', this.#resized, { passive: true }),
      this.#watched.stop,
      listen(this.#canvas, 'contextrestored', this.#schedule),
      watchTheme(this.#element.ownerDocument, this.#win, this.#themed),
      watchFades(this.#element, this.#themed),
      // Glass that moved at a lower resolution shows something new once it rests, as on a frame (#frame): glass drawn
      // from an echo tells nobody.
      this.#renderer.copies.onSharpened((canvas) => {
        if (canvas !== this.#canvas || (this.#source !== null && echoes.has(this.#source))) return
        for (const hear of redrawn) hear(canvas)
      }),
      this.#renderer.onContext((lost) => {
        if (lost) this.#show(false)
        else this.#changed()
      }),
    ]
    // Tinted glass shows nothing of what lies behind it: a scroll changes nothing it draws.
    if (this.#source !== null) {
      offs.push(
        hearBackdrop(this.#win, this.#source, this.#wake, this.#changed),
        followCss(this.#element, this.#win, this.#wake),
      )
    }
    if (this.#droplet !== null) {
      const seen = new IntersectionObserver((entries) => {
        this.#visible = entries.at(-1)?.isIntersecting ?? true
        this.#wake()
      })
      seen.observe(this.#element)
      offs.push(() => {
        seen.disconnect()
      })
    }
    if (this.#pressable !== null) {
      offs.push(interact(this.#pressable, this.#loop))
      // (A card's rim keeps still; a field's leans to the mouse, as theirs does.)
      if (this.#options.card === null) this.#loop.lean(this.#tick)
    }
    return offs
  }

  detach(): void {
    this.#loop.remove(this.#tick)
    for (const off of this.#offs) off()
    this.#transform('', '')
    this.#field?.release()
    delete this.#element.dataset['glassTone']
    this.#renderer.forget(this.#canvas)
    this.#canvas.remove()
  }

  readonly #wake = (): void => {
    if (!this.#refused) this.#loop.request(this.#tick)
  }

  readonly #schedule = (): void => {
    this.#stale = true
    this.#wake()
  }

  /** The glass's own colours may have changed: they are read again. */
  readonly #repainted = (): void => {
    this.#styles.repainted()
    this.#schedule()
  }

  /** The page's theme changed, or a colour it fades in has arrived: the glass's colours are read again. */
  readonly #themed = (): void => {
    this.#styles.pageChanged()
    this.#wake()
  }

  /** The window changed size: styles that depend on it (a breakpoint) are read again. */
  readonly #resized = (): void => {
    this.#styles.glassChanged()
    this.#styles.sourceChanged()
    this.#wake()
  }

  /** The backdrop itself changed (loaded, a new src, a new size): upload it again. */
  readonly #changed = (): void => {
    this.#refused = false
    if (this.#source !== null) {
      this.#renderer.invalidate(this.#source)
      if (!echoes.has(this.#source)) this.#news = true
    }
    this.#schedule()
  }

  /**
   * A frame: the glass steps (interactive glass, then its pull), is moved and scaled, and is drawn.
   * True asks for the next frame.
   */
  readonly #tick: Ticker = (dt) => {
    if (this.#canvas.parentElement !== this.#element) this.#element.prepend(this.#canvas)
    // (Off the page nobody sees it, live glass too. It hears its size when it is back, and draws again.)
    if (this.#renderer.lost || this.#refused || !this.#element.isConnected) {
      this.#rest()
      return false
    }
    const still = this.#loop.still
    const ahead = this.#ahead
    this.#ahead = null
    const moving = ahead?.moving ?? this.#step(dt)
    const fading = this.#tinted?.step(dt, still) === true
    const budding = this.#field?.step(this.#element, dt, still) === true
    const dropping = this.#stepDroplet(dt, still)
    const live = this.#options.live && this.#source !== null
    if (live && this.#source !== null) {
      this.#renderer.invalidate(this.#source)
      this.#stale = true
    }
    const { result, relit, recoloured } = this.#frame(moving && !live, ahead?.seen)
    if (result !== 'same' && result !== 'pending') this.#show(result === 'drawn')
    this.#refused = result === 'tainted' || result === 'failed'
    // Glass that is not drawn (no backdrop yet, or one it cannot show) neither swells nor follows.
    if (result === 'pending') return true
    if (result !== 'drawn' && result !== 'same') {
      this.#rest()
      return false
    }
    return (
      moving ||
      fading ||
      budding ||
      dropping ||
      relit ||
      recoloured ||
      this.#around.held ||
      (live && result === 'drawn')
    )
  }

  /** Interactive glass steps, and is moved and scaled. True while it moves. */
  #step(dt: number): boolean {
    if (this.#pressable === null) return false
    const { translate, scale, bend, moving } = stepGlass(this.#pressable, dt, this.#loop.still)
    this.#transform(translate, scale, bend)
    return moving
  }

  /** The droplet on this frame: out or in as the host says (`data-glass-droplet`; in while it is off screen), nothing without its `data-glass-drop` child. True while it moves. */
  #stepDroplet(dt: number, still: boolean): boolean {
    const droplet = this.#droplet
    const glass = this.#pressable
    if (droplet === null || glass === null) return false
    const mode = this.#element.dataset['glassDroplet']
    const apart = mode === 'apart'
    this.#drop ??= this.#element.querySelector(':scope > [data-glass-drop]') !== null
    const has = (apart || mode === 'merged') && this.#drop
    // Springs step before shapes are read: one more frame lets a droplet that has just come begin to move.
    if (has !== this.#hasDroplet) {
      this.#hasDroplet = has
      this.#wake()
    }
    if (!has) return false
    droplet.mode(apart ? 'apart' : 'merged', glass.motion, this.#element.matches(':disabled'))
    return droplet.step(dt, { wants: apart && this.#visible, pressed: glass.motion.pressed }, still, glass.motion)
  }

  #show(drawn: boolean): void {
    if (!drawn) delete this.#element.dataset['glassTone']
    if (drawn === this.#shown) return
    this.#shown = drawn
    this.#options.onDrawn(drawn)
  }

  /** The glass at rest where it is not drawn: nothing moves or scales it. */
  #rest(): void {
    this.#transform('', '')
    const pressable = this.#pressable
    if (pressable === null) return
    pressable.pull?.reset()
    pressable.motion.held = false
  }

  /** Moves and scales the glass (and bends its content, `--glass-bend`) for a hover, a press, a pull or a pulse ('' at rest), and does not hear that as a change of its style. */
  #transform(translate: string, scale: string, bend = ''): void {
    if (translate === this.#moved && scale === this.#scaled && bend === this.#bent) return
    if (translate !== this.#moved) this.#element.style.translate = translate
    if (scale !== this.#scaled) this.#element.style.scale = scale
    if (bend !== this.#bent) this.#element.style.setProperty('--glass-bend', bend)
    this.#moved = translate
    this.#scaled = scale
    this.#bent = bend
    noteSwell(this.#element, this.#swell())
    this.#watched.quiet()
  }

  /** What `#transform` has written, in numbers: null where the host lies as laid out. */
  #swell(): Swell | null {
    if (this.#moved === '' && this.#scaled === '') return null
    const [x, y] = this.#scaled === '' ? [1] : this.#scaled.split(' ').map(Number)
    const pull = this.#moved === '' ? null : (this.#pressable?.pull ?? null)
    return { scale: { x: x ?? 1, y: y ?? x ?? 1 }, translate: { x: pull?.x.x ?? 0, y: pull?.y.x ?? 0 } }
  }

  /** Measures the glass (unless a guest has: `seen`), works out its frame and draws it, unless it is the frame already shown. */
  #frame(moving: boolean, seen?: Measured): Frame {
    const source = this.#source
    const natural = source === null ? null : naturalSize(source)
    // An image that has not arrived (or never will) has nothing to show yet.
    if (natural !== null && (natural.width <= 0 || natural.height <= 0)) {
      return { result: 'empty', relit: false, recoloured: false }
    }
    const own = seen ?? this.#look()
    const { relit, recoloured } = own
    // Tinted glass it cannot paint (see tinted.ts) is not drawn.
    if (own.look === null) return { result: 'empty', relit, recoloured }
    const mine = { ...own, look: own.look }
    const guest = guestOn(this.#element)
    const part: Part | null = guest === undefined ? mine : guest(mine)
    if (part === null) {
      this.#canvas.style.visibility = 'hidden'
      // (What it held of its surroundings is read again when it is drawn again: no frame is due for it now.)
      this.#around.held = false
      return { result: 'same', relit, recoloured }
    }
    const { look, left, top } = part
    const at = canvasBox(look, left, top)
    let job: RenderJob = { look }
    if (natural !== null) {
      const regions = regionsOf(at, look, this.#styles, natural)
      if (regions === null) return { result: 'empty', relit, recoloured }
      const mirrors = look.grown?.mirrors ?? (look.card === undefined && look.badge !== true)
      const around = mirrors ? this.#around.of(regions.around, look, moving) : undefined
      job = { back: regions.back, around, look, whole: this.#options.live }
    }
    place(this.#canvas, this.#element, roomFor(look), at, part.undo ?? look.pose?.stretch, part.style)
    const key = JSON.stringify(job)
    if (!this.#stale && key === this.#last) return { result: 'same', relit, recoloured }
    this.#stale = false
    const result = this.#renderer.draw(this.#canvas, source, job)
    if (result === 'drawn' && (this.#news || key !== this.#last)) {
      this.#news = false
      for (const hear of redrawn) hear(this.#canvas)
    }
    // (Half of a large backdrop is in: due again, and what it showed last still stands. Forgotten, an echo drawn after the
    // wait passed for news, and two such glasses had each other's picture painted again for ever.)
    if (result === 'pending') this.#stale = true
    else this.#last = result === 'drawn' ? key : ''
    return { result, relit, recoloured }
  }

  /**
   * The glass on this frame: its look (null: tinted glass it cannot paint), and where its layout
   * box is on screen. A press scales interactive glass and a pull moves and stretches it: its box
   * on screen is moved and scaled, its layout size is not. Its canvas is laid out unscaled about
   * the same centre and scales with it (a pull's stretch undone), as Liquid Glass UI's does. Glass
   * that stays still is placed from its box's top left corner, as it always was. `recoloured`:
   * tinted glass's colour has begun to change, and the next frame is due.
   */
  #look(): Measured {
    const element = this.#element
    const width = element.offsetWidth
    const height = element.offsetHeight
    const surface = this.#styles.surface()
    let tinted: LookInput['tinted']
    let recoloured = false
    const card = this.#options.card?.of(surface, this.#win)
    const field = this.#field?.of(surface, this.#win)
    if (this.#tinted === null) {
      const tone = card?.tone ?? field?.tone ?? toneOf(surface)
      if (element.dataset['glassTone'] !== tone) element.dataset['glassTone'] = tone
    } else ({ tinted, recoloured } = this.#tinted.frame(this.#styles, surface, this.#watched.quiet))
    const rect = element.getBoundingClientRect()
    const scaled = this.#pressable !== null
    const left = scaled ? rect.x + (rect.width - width) / 2 : rect.x
    const top = scaled ? rect.y + (rect.height - height) / 2 : rect.y
    let pose: Pose | undefined
    let relit = false
    if (this.#pressable !== null) {
      const box = { x: left, y: top, width, height }
      const dropped = this.#hasDroplet ? this.#droplet?.dropped : undefined
      ;({ pose, relit } = pressedPose(this.#pressable, this.#loop.cursor, box, surface, dropped))
    }
    const swell = Math.max(0.5, this.#pressable?.motion.scale.x ?? 1)
    if (this.#tinted?.unpaintable === true) return { look: null, left, top, swell, relit, recoloured }
    let shaped: LookInput['field']
    if (field !== undefined && pose !== undefined) ({ look: shaped, pose } = this.#field!.frame(field, pose, height))
    const { refraction, tint, shadow } = this.#options
    const { radius, corners } = this.#styles.shape(width, height)
    const dpr = this.#win.devicePixelRatio
    const badge = this.#options.badge
    const look = {
      width,
      height,
      dpr,
      radius,
      corners,
      surface,
      refraction,
      tint,
      tinted,
      pose,
      card: card?.card,
      shadow,
      field: shaped,
      badge,
    }
    return { look, left, top, swell, relit, recoloured }
  }
}
