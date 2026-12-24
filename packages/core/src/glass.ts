import { attachAnyBackdrop } from './dom-backdrop.ts'
import type { Pressable } from './interaction.ts'
import { PULSE, pulseGlass } from './pulse.ts'
import { CardGlass, type GlassOptics } from './card.ts'
import { FieldGlass } from './field-look.ts'
import { drawsSvgBackdrop, RimFilter, shapeOf } from './svg.ts'
import { watchSwap, type GlassSwap } from './swap.ts'
import { PLAIN_QUERY, type GlassTier } from './tier.ts'
import type { Shadow } from './shadow-look.ts'
import type { BackdropSource } from './webgl.ts'

export type GlassOptions = {
  /**
   * How far the very edge reads into the glass, in CSS pixels. On the svg tier the default is 24,
   * kept to at most half the bevel (beyond that the rim would show the page mirrored instead of
   * bent). On the webgl2 tier the default is Liquid Glass UI's own (44/120 of the glass's height).
   */
  refraction?: number
  /**
   * Width of the refracting band along the rim on the svg tier, in CSS pixels. Default 48. The
   * webgl2 tier works its bevel out from the glass's size and corners, as Liquid Glass UI does.
   */
  bevel?: number
  /**
   * On the webgl2 tier, how much of the glass's own colour (white on a light page, black on a dark
   * one) covers what it shows: 0 is clear glass, 1 opaque. Default 0.6, as Liquid Glass UI's; on
   * card glass 0.85 on a light page and 0.62 on a dark one (yours applies to both).
   */
  tint?: number
  /**
   * Button glass: how far its drop shadow reaches (`offset`) and how soft it is (`softness`), as shares of
   * its own (1 each). A glass several buttons tall (a stacked button group) has the shadow of one button.
   * It sits below the glass, so the room the canvas keeps there is as it always was.
   */
  shadow?: Partial<Shadow>
  /**
   * What the glass is: `button` (the default), Liquid Glass UI's button glass, or `card`, its
   * card glass (GlassCard): the rim pulls the backdrop towards the centre, then a frost of `blur`
   * px, 1.5 times as saturated, under an 85% white tint (62% of rgb(40 40 40) on a dark page, with
   * a white line just inside its rim), and no rim light or drop shadow of its own: give the element
   * `data-glass-card` for the card's CSS look and shadow. A card is a surface: it takes the light
   * under a press, as theirs does, and nothing else (`interactive`, `pull`, `refraction` and
   * `bevel` do not apply to it). `badge` is the glass of their GlassBadge (createBadge draws it
   * from a picture of its own): a pill that bends the picture the element paints under it, with a
   * lens of its own; it takes no tint or frost of yours, and leans its rim towards the mouse.
   */
  kind?: GlassKind
  /** Card and field glass: its frost in CSS px, as CSS `blur()`. Default 3; 0 shows the backdrop sharp. */
  blur?: number
  /** Field glass: the height its shading is for (CSS px), however far the element grows. Default the element's own height when it is first drawn. */
  restHeight?: number
  /** Card and field glass: fine-tuning of its glass (lines, frost, bend, saturation), merged over its own. */
  optics?: GlassOptics
  /**
   * The glass's material, as Liquid Glass UI's: `clear` (the default) bends and tints the backdrop.
   * `tinted` is glass in the element's own CSS background colour (your class or style colours it,
   * hover colours included, cross-fading), drawn with the same light, shadow, rim and press, and
   * a 1 px line where the element has a solid border. It shows nothing of what lies behind it, so
   * it needs no backdrop: it draws on the webgl2 tier wherever WebGL2 is available (a backdrop
   * passed with it is not used). Drawn, it hides the element's own fill, border colour and shadow.
   * Glass it cannot paint (a background image, a dashed border, no colour at all) stays on the
   * tier below.
   */
  material?: GlassMaterial
  /**
   * An image or canvas on the page under the glass, or an ImageData: a picture of the viewport
   * (the page-picture export makes one). Where WebGL2 is available the glass then draws
   * itself as Liquid Glass UI's button glass does (the webgl2 tier), in every engine: bend, tint,
   * rim light and drop shadow, from this backdrop. The glass shows only this backdrop: page content
   * between it and the glass does not show through. The material's custom properties (--glass-blur,
   * --glass-tint and the rest) style the css and svg tiers only.
   *
   * As Liquid Glass UI's GlassLayer takes it, `backdrop` may also be a CSS selector: the glass then refracts what the
   * DOM holds behind it, in the closest ancestor that matches (the body where none does), the glass beside it included,
   * and never itself. That picture is painted by the page picture's painter (a chunk of its own, loaded when first
   * asked for) over the glass and what its rim reaches, again when the content changes, at most once a frame and not at
   * all while the page rests (every frame with `live`). What it cannot paint, or cannot hear change (a video, a canvas
   * of your own), takes `live` or a canvas instead.
   */
  backdrop?: BackdropSource | string | undefined
  /** Upload and redraw the backdrop on every frame, for a canvas that changes. Default false. */
  live?: boolean
  /**
   * On the webgl2 tier, answer the pointer as Liquid Glass UI's buttons do: swell under the mouse
   * (width and height wobbling), grow more under a press, let light in where a press lands and
   * lighten under it while it is held, and lean the rim light towards the mouse. Space and Enter
   * light the glass in the focused element. The glass's CSS `scale` is set while it swells. Under
   * reduced motion it neither swells nor flashes, and the light under a press comes and goes at
   * once. Default false: the glass stays still.
   */
  interactive?: boolean
  /**
   * With `interactive`, hold and drag: a pointer that presses the glass and drags away pulls it
   * after itself a little way (a rubber band), stretches it along the pull and thins it across,
   * and it swings back like gel when let go, as Liquid Glass UI's buttons do (their default). It
   * stays pressed while held, outside it too. The glass's CSS `translate` (added to its own) and
   * `scale` are set while it moves; its content moves with it. A press that does not move clicks
   * as ever, and the keys move nothing. Under reduced motion nothing is pulled. Default false.
   */
  pull?: boolean
  /**
   * Button glass with a droplet beside it, as the action button has: the host's direct `data-glass-drop` child is a round
   * droplet that the glass splits off from its body (`data-glass-droplet="apart"` on the host) and melts back in
   * (`merged`), on springs, the glass nodding once as it does. With `interactive`. Default false.
   */
  droplet?: boolean
  /** The highest tier to use. Default webgl2 (with a backdrop, or tinted), else svg. */
  tier?: GlassTier
}

/** What the glass is: see `GlassOptions.kind`. */
export type GlassKind = 'button' | 'card' | 'field' | 'badge'

/** What the glass is made of: see `GlassOptions.material`. */
export type GlassMaterial = 'clear' | 'tinted'

export type Glass = {
  /** The tier drawing this glass right now. It changes when a preference changes. */
  readonly tier: GlassTier
  /** Takes the glass off: listeners, observers, the filter and the canvas go, and the element is left as it was. Safe to call twice. */
  destroy(): void
  /**
   * The glass answers once, as if hovered and pressed for `hold` seconds (default 0.16: a nod),
   * lit as by a press at its centre, and lets go (Liquid Glass UI's GlassLayer `pulse`; the action
   * button does it when its action succeeds). While it lasts the element carries `--glass-bend`
   * (two numbers): put `scale: var(--glass-bend, 1)` on the content that should stretch with the
   * glass. True when it played, false where it cannot (the glass is not drawn on the webgl2 tier,
   * is not `interactive`, is disabled): the caller may answer in its own way. Under reduced motion
   * it plays nothing and says true.
   */
  pulse(hold?: number): boolean
}

/** The glass on each element: one per element, so two callers never take each other's filter off. */
const glasses = new WeakMap<HTMLElement, Glass>()

const RANK: Record<GlassTier, number> = { css: 0, svg: 1, webgl2: 2 }

/**
 * Puts glass on an element. The look itself comes from glass.css (the element gets
 * `data-glass`); this adds what CSS cannot do alone. With a `backdrop`, a WebGL2 canvas inside the
 * glass bends, blurs and saturates that backdrop (the webgl2 tier, reported once it has drawn);
 * tinted glass (`material: 'tinted'`, which also sets `data-glass-material`) draws there in the
 * element's own colour, with no backdrop. Without either, or where that cannot draw, the rim
 * bends through an SVG filter where the browser draws SVG backdrop filters (svg), else the CSS
 * material stays as it is (css). Refraction is dropped while the user asks for reduced
 * transparency, more contrast or forced colours.
 *
 * There is one glass per element: calling it again on the same element returns the glass it
 * already has, and the options of that later call are ignored.
 */
export function createGlass(element: HTMLElement, options: GlassOptions = {}): Glass {
  const existing = glasses.get(element)
  if (existing !== undefined) return existing
  const bevel = options.bevel ?? 48
  const glass = new GlassView(element, {
    ...options,
    bevel,
    refraction: Math.min(options.refraction ?? 24, bevel / 2),
    ownRefraction: options.refraction,
  })
  glasses.set(element, glass)
  made.set(element, options)
  return glass
}

/** refraction is the svg tier's; ownRefraction what the caller asked for (the webgl2 tier has its own default). */
type Settings = GlassOptions & { refraction: number; bevel: number; ownRefraction: number | undefined }

/** What the glass on `element` was made with: a popup's takes the picture its button's has (popup-picture.ts). */
export const optionsOn = (element: HTMLElement): GlassOptions | undefined => made.get(element)

const made = new WeakMap<HTMLElement, GlassOptions>()

class GlassView implements Glass {
  readonly #element: HTMLElement
  readonly #settings: Settings
  readonly #restore: () => void
  readonly #svgCapable: boolean
  readonly #plain: MediaQueryList | undefined
  readonly #unwatch: () => void
  /** A button's label and icon that change (an action button writes its own, a select's button shows what is picked). */
  readonly #swap: GlassSwap | null
  #tier: GlassTier = 'css'
  #rim: RimFilter | null = null
  #backdrop: ReturnType<typeof attachAnyBackdrop> = null
  #drawn = false
  #glass: Pressable | null = null
  #destroyed = false

  constructor(element: HTMLElement, settings: Settings) {
    this.#element = element
    this.#settings = settings
    const win = element.ownerDocument.defaultView
    this.#restore = remember(element, settings.material === 'tinted')
    this.#svgCapable = drawsSvgBackdrop(win)
    this.#plain = win?.matchMedia(PLAIN_QUERY)
    this.#unwatch = watchShape(element, this.#drawRim)
    const says = Object.hasOwn(element.dataset, 'glassButton') && !Object.hasOwn(element.dataset, 'glassSelectTrigger')
    this.#swap = says && settings.droplet !== true ? watchSwap(element) : null
    this.#plain?.addEventListener('change', this.#update)
    this.#update()
  }

  get tier(): GlassTier {
    return this.#tier
  }

  pulse(hold = PULSE.hold): boolean {
    return this.#backdrop !== null && this.#drawn && pulseGlass(this.#glass, hold)
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    glasses.delete(this.#element)
    made.delete(this.#element)
    this.#plain?.removeEventListener('change', this.#update)
    this.#unwatch()
    this.#swap?.destroy()
    this.#backdrop?.()
    this.#backdrop = null
    this.#dropRim()
    this.#restore()
  }

  #allows(tier: GlassTier): boolean {
    return RANK[tier] <= RANK[this.#settings.tier ?? 'webgl2']
  }

  /** Starts or stops the backdrop canvas, then picks the tier. */
  readonly #update = (): void => {
    if (this.#destroyed) return
    const { backdrop, optics, tint, blur } = this.#settings
    const tinted = this.#settings.material === 'tinted'
    const wanted = (tinted || backdrop !== undefined) && this.#plain?.matches !== true && this.#allows('webgl2')
    if (wanted && this.#backdrop === null) {
      const card = this.#settings.kind === 'card'
      const field = this.#settings.kind === 'field'
      const badge = this.#settings.kind === 'badge'
      this.#backdrop = attachAnyBackdrop(this.#element, tinted ? null : (backdrop ?? null), {
        refraction: this.#settings.ownRefraction,
        tint,
        shadow: shadowOf(this.#settings.shadow),
        live: this.#settings.live === true,
        // (A card or a field is a surface: it takes the light under a press, and nothing else. A badge is one too, and leans to the mouse.)
        interactive: card || field || badge || this.#settings.interactive === true,
        pull: !card && !field && !badge && this.#settings.pull === true,
        card: card ? new CardGlass(optics, tint, blur) : null,
        field: field ? new FieldGlass(optics, tint, blur, this.#settings.restHeight) : null,
        badge,
        droplet: this.#settings.droplet === true,
        onDrawn: (drawn) => {
          this.#drawn = drawn
          this.#apply()
        },
        onGlass: (glass) => {
          this.#glass = glass
        },
      })
    }
    if (!wanted && this.#backdrop !== null) {
      this.#backdrop()
      this.#backdrop = null
      this.#drawn = false
    }
    this.#apply()
  }

  /** The tier is webgl2 once the backdrop has drawn, else svg where it can draw, else css. */
  #apply(): void {
    if (this.#destroyed) return
    // (Only button glass bends on the svg tier. A card, a badge and a field are tint, blur and saturate until webgl2 draws them, as theirs: GlassLayer has no SVG path.)
    const bent = (this.#settings.kind ?? 'button') === 'button'
    const svg = this.#svgCapable && bent && this.#plain?.matches !== true && this.#allows('svg')
    this.#tier = this.#backdrop !== null && this.#drawn ? 'webgl2' : svg ? 'svg' : 'css'
    // (A select's button is a plain pill until it is drawn, as theirs: nothing reads a filter there.)
    const plainPill = Object.hasOwn(this.#element.dataset, 'glassSelectTrigger')
    if (this.#tier === 'svg' && this.#rim === null && !plainPill) {
      this.#rim = new RimFilter(this.#element.ownerDocument, this.#settings.refraction)
      this.#drawRim()
      this.#element.style.setProperty('--glass-refraction', `url(#${this.#rim.id})`)
    }
    if (this.#tier !== 'svg') this.#dropRim()
    this.#element.dataset['glassTier'] = this.#tier
  }

  readonly #drawRim = (): void => {
    this.#rim?.draw(shapeOf(this.#element), this.#settings.bevel)
  }

  #dropRim(): void {
    this.#rim?.remove()
    this.#rim = null
    this.#element.style.removeProperty('--glass-refraction')
  }
}

/** Calls `draw` when the element's size changes, or a class or style that may change its radius. */
function watchShape(element: HTMLElement, draw: () => void): () => void {
  const resize = new ResizeObserver(draw)
  const restyle = new MutationObserver(draw)
  resize.observe(element)
  restyle.observe(element, { attributes: true, attributeFilter: ['class', 'style'] })
  return () => {
    resize.disconnect()
    restyle.disconnect()
  }
}

/** The shadow tuning a caller gave, whole; undefined where none. */
function shadowOf(shadow: Partial<Shadow> | undefined): Shadow | undefined {
  return shadow === undefined ? undefined : { softness: shadow.softness ?? 1, offset: shadow.offset ?? 1 }
}

/** Marks the element as glass (and tinted glass as such) and returns what puts it back exactly as it was. */
function remember(element: HTMLElement, tinted: boolean): () => void {
  const hadGlass = Object.hasOwn(element.dataset, 'glass')
  const hadMaterial = Object.hasOwn(element.dataset, 'glassMaterial')
  const hadStyle = element.hasAttribute('style')
  if (!hadGlass) element.dataset['glass'] = ''
  if (tinted && !hadMaterial) element.dataset['glassMaterial'] = 'tinted'
  return () => {
    delete element.dataset['glassTier']
    if (!hadGlass) delete element.dataset['glass']
    if (tinted && !hadMaterial) delete element.dataset['glassMaterial']
    if (!hadStyle && element.getAttribute('style') === '') element.removeAttribute('style')
  }
}
