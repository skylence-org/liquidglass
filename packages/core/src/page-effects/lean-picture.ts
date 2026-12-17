/**
 * The picture of the page a lean reads (lean-run.ts): taken with page-picture when the lean begins,
 * uploaded into a texture of the lean's own, taken again when it went stale (an image that came
 * late) and drawn again over the field, RETAKE ms apart, while something in it moves by itself.
 */

import type { Core } from './hook.ts'
import { createPagePicture, type PagePicture, type PagePictures } from '../page-picture/index.ts'
import type { Renderer } from '../webgl.ts'
import type { Field } from './lean-math.ts'
import type { LeanPass } from './lean-pass.ts'

/** A field with something in it that moves by itself is pictured again this often, in ms (theirs). */
const RETAKE = 120

export class FieldPicture {
  picture: PagePicture | null = null
  texture: WebGLTexture | null = null
  readonly #core: Core
  readonly #doc: Document
  readonly #renderer: Renderer
  readonly #pass: LeanPass
  readonly #field: Field
  readonly #skip: (element: Element) => boolean
  readonly #pictures: PagePictures
  readonly #failed: () => void
  #takenAt = 0
  #taking = false
  #stale = false
  #gone = false

  /** `skip`: what is left out of the picture; `failed`: no picture came. */
  constructor(
    core: Core,
    doc: Document,
    renderer: Renderer,
    pass: LeanPass,
    field: Field,
    skip: (element: Element) => boolean,
    failed: () => void,
  ) {
    this.#core = core
    this.#doc = doc
    this.#renderer = renderer
    this.#pass = pass
    this.#field = field
    this.#skip = skip
    this.#failed = failed
    this.#pictures = createPagePicture(
      {
        skip,
        onStale: () => {
          this.#stale = true
        },
      },
      doc,
    )
  }

  /** A picture of the page, uploaded: false where it was given back first or none came. */
  async take(now: number): Promise<boolean> {
    this.#taking = true
    this.#stale = false
    this.#takenAt = now
    try {
      const picture = await this.#pictures.take()
      if (this.#gone) return false
      this.picture = picture
      return this.#upload()
    } catch {
      this.#failed()
      return false
    } finally {
      this.#taking = false
    }
  }

  /** On a frame: a picture gone stale is taken again; one with something moving in it is drawn again over the field. */
  refresh(now: number): void {
    if (this.#taking) return
    if (this.#stale) void this.take(now)
    else if (now - this.#takenAt >= RETAKE) {
      this.#takenAt = now
      if (this.#moving()) void this.#retake()
    }
  }

  /** The pictures and the texture are given back. */
  dispose(): void {
    this.#gone = true
    this.#pictures.dispose()
    const { texture } = this
    if (texture !== null)
      this.#core.borrow(this.#doc, this.#renderer, (gl) => {
        gl.deleteTexture(texture)
      })
    this.texture = null
    this.picture = null
  }

  async #retake(): Promise<void> {
    const field = this.#field
    this.#taking = true
    try {
      await this.#pictures.retake(
        new DOMRectReadOnly(field.left, field.top, field.right - field.left, field.bottom - field.top),
      )
      if (!this.#gone) this.#upload()
    } catch {
      this.#failed()
    } finally {
      this.#taking = false
    }
  }

  #upload(): boolean {
    const { picture } = this
    if (picture === null) return false
    const pass = this.#pass
    this.texture = this.#core.borrow(this.#doc, this.#renderer, () => pass.upload(this.texture, picture.source)) ?? null
    return this.texture !== null
  }

  /** Whether something in the field moves by itself: an animation or a transition running on an element in the picture that reaches the field. */
  #moving(): boolean {
    const field = this.#field
    return this.#doc.getAnimations().some((animation) => {
      const { effect } = animation
      if (animation.playState !== 'running' || !(effect instanceof KeyframeEffect) || effect.target === null)
        return false
      for (let el: Element | null = effect.target; el !== null; el = el.parentElement) if (this.#skip(el)) return false
      const box = effect.target.getBoundingClientRect()
      return (
        box.width > 0 &&
        box.height > 0 &&
        box.right > field.left &&
        box.left < field.right &&
        box.bottom > field.top &&
        box.top < field.bottom
      )
    })
  }
}
