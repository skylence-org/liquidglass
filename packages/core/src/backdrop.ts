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
import { interact, type Pressable } from './interaction.ts'
import { roomFor, toneOf, type LookInput } from './look.ts'
import { Motion } from './motion.ts'
import type { OwnView } from './own-motion.ts'
import { pressedPose, stepGlass, type Pose } from './pose.ts'
import { noteSwell, type Swell } from './position.ts'
import { Pull } from './pull.ts'
import { observe, StyleCache, watchTheme } from './styles.ts'
import { TintedColour } from './tinted.ts'
import type { BackdropSource, Renderer, RenderJob, RenderResult } from './webgl.ts'

type Fit = NonNullable<ReturnType<StyleCache['content']>>
/** What a frame writes on the glass's element. */
type Moved = ReturnType<typeof stepGlass>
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
  /** Glass that moves itself: how far its element is moved by what was last written (px). */
  #shifted = { x: 0, y: 0 }
  readonly #around = new Around()
  /** Field glass: its droplets and its look (field.ts). */
  readonly #field: FieldDriver | null
  /** Button glass with a droplet beside it (droplet.ts), and whether the host has the markup for one now. */
  readonly #droplet: Droplet | null
  #hasDroplet = false
  /** Whether the host has a droplet's element among its children (null: not looked for since they changed), and is on screen. */
  #drop: boolean | null = null
  #visible = true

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
          own: options.own,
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
      listen(this.#win, 'resize', this.#resized, { passive: true }),
      this.#watched.stop,
      listen(this.#canvas, 'contextrestored', this.#schedule),
      watchTheme(this.#element.ownerDocument, this.#win, () => {
        this.#styles.pageChanged()
        this.#wake()
      }),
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
    let moving = false
    let own: Moved | null = null
    if (this.#pressable !== null) {
      const stepped = stepGlass(this.#pressable, dt, still)
      // (Glass that moves itself is moved once the frame has read where things are.)
      if (this.#options.own === undefined) this.#transform(stepped.translate, stepped.scale, stepped.bend)
      else own = stepped
      moving = stepped.moving
    }
    const fading = this.#tinted?.step(dt, still) === true
    const budding = this.#field?.step(this.#element, dt, still) === true
    const dropping = this.#stepDroplet(dt, still)
    const live = this.#options.live && this.#source !== null
    if (live && this.#source !== null) {
      this.#renderer.invalidate(this.#source)
      this.#stale = true
    }
    const { result, relit, recoloured } = this.#frame(moving && !live, own)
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

  /** Glass that moves itself hears what it is drawn from on this frame. */
  #tellOwner(view: Pick<OwnView, 'glass' | 'left' | 'top'>, fit: Fit | null, fresh: boolean): void {
    const source = this.#source
    if (source !== null && fit !== null) this.#options.own?.drawn({ ...view, source, ...fit, fresh })
  }

  /** The glass at rest where it is not drawn: nothing moves or scales it. */
  #rest(): void {
    this.#options.own?.reset()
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
    if (this.#options.own !== undefined) this.#shifted = { ...this.#options.own.shift }
    noteSwell(this.#element, this.#swell())
    this.#watched.quiet()
  }

  /** What `#transform` has written, in numbers: null where the host lies as laid out. */
  #swell(): Swell | null {
    if (this.#moved === '' && this.#scaled === '') return null
    const [x, y] = this.#scaled === '' ? [1] : this.#scaled.split(' ').map(Number)
    const scale = { x: x ?? 1, y: y ?? x ?? 1 }
    if (this.#options.own !== undefined) return { scale, translate: this.#options.own.shift }
    const pull = this.#moved === '' ? null : (this.#pressable?.pull ?? null)
    return { scale, translate: { x: pull?.x.x ?? 0, y: pull?.y.x ?? 0 } }
  }

  /** Measures the glass, works out its frame and draws it, unless it is the frame already shown. `own`: where glass that moves itself goes, written once all is read. */
  #frame(moving: boolean, own: Moved | null): Frame {
    const source = this.#source
    const natural = source === null ? null : naturalSize(source)
    // An image that has not arrived (or never will) has nothing to show yet.
    if (natural !== null && (natural.width <= 0 || natural.height <= 0)) {
      return { result: 'empty', relit: false, recoloured: false }
    }
    const { look, left, top, relit, recoloured } = this.#look()
    // Tinted glass it cannot paint (see tinted.ts) is not drawn.
    if (look === null) return { result: 'empty', relit, recoloured }
    const at = canvasBox(look, left, top)
    let job: RenderJob = { look }
    const fit = natural === null ? null : this.#styles.content(natural)
    if (natural !== null) {
      const regions = regionsOf(at, look, fit)
      if (regions === null) return { result: 'empty', relit, recoloured }
      const around =
        look.card === undefined && look.badge !== true ? this.#around.of(regions.around, look, moving) : undefined
      job = { back: regions.back, around, look, whole: this.#options.live }
    }
    const corner = place(this.#canvas, this.#element, roomFor(look), at, look.pose?.stretch)
    if (own !== null) this.#transform(own.translate, own.scale, own.bend)
    const view = { glass: { ...at, ...corner }, left, top }
    const key = JSON.stringify(job)
    if (!this.#stale && key === this.#last) {
      this.#tellOwner(view, fit, false)
      return { result: 'same', relit, recoloured }
    }
    this.#stale = false
    const result = this.#renderer.draw(this.#canvas, source, job)
    if (result === 'drawn') this.#tellOwner(view, fit, true)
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

  /** Where the layout box of the glass is on screen. */
  #corner(width: number, height: number): { left: number; top: number } {
    const rect = this.#element.getBoundingClientRect()
    if (this.#pressable === null) return { left: rect.x, top: rect.y }
    const left = rect.x + (rect.width - width) / 2
    const top = rect.y + (rect.height - height) / 2
    const { own } = this.#options
    if (own === undefined) return { left, top }
    // (Glass that moves itself still lies where the last frame wrote it.)
    return { left: left + own.shift.x - this.#shifted.x, top: top + own.shift.y - this.#shifted.y }
  }

  /**
   * The glass on this frame: its look (null: tinted glass it cannot paint), and where its layout
   * box is on screen. A press scales interactive glass and a pull moves and stretches it: its box
   * on screen is moved and scaled, its layout size is not. Its canvas is laid out unscaled about
   * the same centre and scales with it (a pull's stretch undone), as Liquid Glass UI's does. Glass
   * that stays still is placed from its box's top left corner, as it always was. `recoloured`:
   * tinted glass's colour has begun to change, and the next frame is due.
   */
  #look(): { look: LookInput | null; left: number; top: number; relit: boolean; recoloured: boolean } {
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
    const { left, top } = this.#corner(width, height)
    let pose: Pose | undefined
    let relit = false
    if (this.#pressable !== null) {
      const box = { x: left, y: top, width, height }
      const dropped = this.#hasDroplet ? this.#droplet?.dropped : undefined
      ;({ pose, relit } = pressedPose(this.#pressable, this.#loop.cursor, box, surface, dropped))
    }
    if (this.#tinted?.unpaintable === true) return { look: null, left, top, relit, recoloured }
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
    return { look, left, top, relit, recoloured }
  }
}
