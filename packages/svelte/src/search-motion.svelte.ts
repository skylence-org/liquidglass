import { dropletsFit, SEARCH, SEARCH_HEIGHT } from '@skylence-ai/liquidglass'
import { untrack } from 'svelte'

import type { GlassSearchLayer } from './composites.js'
import type { SearchRow, SearchState } from './search.svelte.js'

export type MotionGiven = {
  layers(): readonly GlassSearchLayer[]
  disabled(): boolean
  layersAfter(): number
  host(): HTMLElement | null
}

/**
 * How a search field moves: the layers that bud off once the empty field has been waited on, the field's height (the
 * goal its glass grows to) and the results it keeps while it shuts. Make it while a component is set up.
 */
export class SearchMotion {
  readonly #state: SearchState
  readonly #given: MotionGiven
  /** The width of the field and the height of the results under it (px): the page's to say. */
  width = $state(0)
  bodyHeight = $state(0)
  /** Whether the field or something in it has focus, and whether a mouse is over it. */
  focused = $state(false)
  hovered = $state(false)
  /** The empty field has been waited on for `layersAfter` ms. */
  #rested = $state(false)
  /** The droplets are on their way back in: the field waits for them before it opens. */
  melting = $state(false)
  /** The field shuts, its last results still in the glass until the edge has cut them. */
  leaving = $state(false)

  readonly droplets = $derived.by(() => {
    const layers = this.#given.layers()
    return layers.slice(0, dropletsFit(this.width, layers.length))
  })
  readonly #waits = $derived.by(
    () => (this.focused || this.hovered) && !this.#state.active && this.droplets.length > 0 && !this.#given.disabled(),
  )
  /** The layers are out as droplets. */
  readonly apart = $derived.by(() => this.#waits && this.#rested)
  readonly #live = $derived.by(() => ({
    rows: this.#state.rows,
    chips: this.#state.chips,
    root: this.#state.chosen === null,
  }))
  #last = $state.raw<{ rows: readonly SearchRow[]; chips: readonly GlassSearchLayer[]; root: boolean }>({
    rows: [],
    chips: [],
    root: true,
  })
  /** What the field shows: its results, or the last it had while it shuts. */
  readonly shown = $derived.by(() => (this.#state.open ? this.#live : this.#last))
  /** The room the droplets take at the field's end (px). */
  readonly room = $derived.by(() => this.droplets.length * (SEARCH_HEIGHT + SEARCH.gap))
  /** The field's height with its results (px): the glass grows to it. */
  readonly goal = $derived.by(() => SEARCH_HEIGHT + (this.#state.open && !this.melting ? this.bodyHeight : 0))

  constructor(state: SearchState, given: MotionGiven) {
    this.#state = state
    this.#given = given
    let wasApart = false
    let wasOpen = untrack(() => state.open)
    $effect.pre(() => {
      if (this.apart === wasApart) return
      wasApart = this.apart
      this.melting = !wasApart
    })
    $effect.pre(() => {
      if (state.open) this.#last = this.#live
      if (state.open === wasOpen) return
      wasOpen = state.open
      this.leaving = !wasOpen
    })
    $effect(() => this.#rest())
    $effect(() => this.#melt())
    $effect(() => this.#shut())
  }

  #rest(): (() => void) | undefined {
    if (!this.#waits) return undefined
    const id = setTimeout(
      () => {
        this.#rested = true
      },
      Math.max(0, this.#given.layersAfter()),
    )
    return () => {
      clearTimeout(id)
      this.#rested = false
    }
  }

  /** For `SEARCH.meltMs` after the droplets start to go back in, the body is short of its end. */
  #melt(): (() => void) | undefined {
    if (!this.melting) return undefined
    const id = setTimeout(() => {
      this.melting = false
    }, SEARCH.meltMs)
    return () => {
      clearTimeout(id)
    }
  }

  #shut(): (() => void) | undefined {
    const host = this.#given.host()
    if (!this.leaving || host === null) return undefined
    // Reduced motion, or shut before it ever grew (emptied while its droplets melted back in): nothing will end.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || host.offsetHeight <= SEARCH_HEIGHT + 0.5) {
      this.leaving = false
      return undefined
    }
    const ended = (event: Event): void => {
      if (event.target !== host || (event instanceof TransitionEvent && event.propertyName !== 'height')) return
      this.leaving = false
    }
    host.addEventListener('glass-settle', ended)
    host.addEventListener('transitionend', ended)
    return () => {
      host.removeEventListener('glass-settle', ended)
      host.removeEventListener('transitionend', ended)
    }
  }
}
