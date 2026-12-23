import {
  afterRenderEffect,
  computed,
  effect,
  linkedSignal,
  signal,
  untracked,
  type Signal,
  type WritableSignal,
} from '@angular/core'
import { dropletsFit, SEARCH, SEARCH_HEIGHT, type GlassTempo } from '@skylence-ai/liquidglass'

import { injectGlassTempo } from './tempo.ts'
import type { GlassSearchLayer, SearchRow } from './search-state.ts'

/** True once `waits` has been true for `after` ms; false as soon as it is not. */
function rests(waits: Signal<boolean>, after: Signal<number>): Signal<boolean> {
  const rested = signal(false)
  effect((onCleanup) => {
    if (!waits()) {
      rested.set(false)
      return
    }
    const id = setTimeout(
      () => {
        rested.set(true)
      },
      Math.max(0, after()),
    )
    onCleanup(() => {
      clearTimeout(id)
    })
  })
  return rested
}

/** True from the change of `of` from true to false, until it is set to false. */
const ending = (of: Signal<boolean>): WritableSignal<boolean> =>
  linkedSignal<boolean, boolean>({ source: of, computation: (now, before) => !now && before?.source === true })

/** True for `SEARCH.meltMs` after the droplets start to go back in: the body is short of its end and the field waits for it. */
function melts(apart: Signal<boolean>): Signal<boolean> {
  const melting = ending(apart)
  effect((onCleanup) => {
    if (!melting()) return
    const id = setTimeout(() => {
      melting.set(false)
    }, SEARCH.meltMs)
    onCleanup(() => {
      clearTimeout(id)
    })
  })
  return melting
}

export type Shown = { rows: SearchRow[]; chips: readonly GlassSearchLayer[]; root: boolean }

/** What the field shows while it shuts: its last results stay in the glass until the edge has cut them. */
function shuts(
  open: Signal<boolean>,
  live: Signal<Shown>,
  host: () => HTMLElement,
): { leaving: Signal<boolean>; shown: Signal<Shown> } {
  const leaving = ending(open)
  const shown = linkedSignal<Shown | null, Shown>({
    source: () => (open() ? live() : null),
    computation: (now, before) => now ?? before?.value ?? untracked(live),
  })
  afterRenderEffect((onCleanup) => {
    if (!leaving()) return
    const element = host()
    const done = (): void => {
      leaving.set(false)
    }
    // Reduced motion, or shut before it ever grew (emptied while its droplets melted back in): nothing will end.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || element.offsetHeight <= SEARCH_HEIGHT + 0.5) {
      done()
      return
    }
    const ended = (event: Event): void => {
      if (event.target === element && (!(event instanceof TransitionEvent) || event.propertyName === 'height')) done()
    }
    element.addEventListener('glass-settle', ended)
    element.addEventListener('transitionend', ended)
    onCleanup(() => {
      element.removeEventListener('glass-settle', ended)
      element.removeEventListener('transitionend', ended)
    })
  })
  return { leaving, shown }
}

/** The width of the host and the height of the results under the field, kept as the page changes them. */
function measures(host: () => HTMLElement, body: () => HTMLElement): { width: Signal<number>; height: Signal<number> } {
  const width = signal(0)
  const height = signal(0)
  afterRenderEffect((onCleanup) => {
    const [outside, inside] = [host(), body()]
    const measure = (): void => {
      width.set(outside.offsetWidth)
      height.set(inside.offsetHeight)
    }
    measure()
    const watching = new ResizeObserver(measure)
    watching.observe(outside)
    watching.observe(inside)
    onCleanup(() => {
      watching.disconnect()
    })
  })
  return { width, height }
}

export type SearchMotion = {
  /** It moves at the quick tempo. */
  quick: Signal<boolean>
  /** Whether the field or something in it has focus, and whether a mouse is over it. */
  focused: WritableSignal<boolean>
  hovered: WritableSignal<boolean>
  droplets: Signal<readonly GlassSearchLayer[]>
  /** The layers are out as droplets. */
  apart: Signal<boolean>
  /** The droplets are on their way back in: the field waits for them before it opens. */
  melting: Signal<boolean>
  leaving: Signal<boolean>
  /** What the field shows: its results, or the last it had while it shuts. */
  shown: Signal<Shown>
  /** The room the droplets take at the field's end (px). */
  room: Signal<number>
  /** The field's height with its results (px): the glass grows to it. */
  goal: Signal<number>
}

/**
 * How the field moves: the layers that bud off once the empty field has been waited on, the field's height (the
 * goal its glass grows to) and the results it keeps while it shuts. Call it in an injection context.
 */
export function searchMotion(given: {
  host: () => HTMLElement
  body: () => HTMLElement
  layers: Signal<readonly GlassSearchLayer[]>
  active: Signal<boolean>
  open: Signal<boolean>
  disabled: Signal<boolean>
  layersAfter: Signal<number>
  live: Signal<Shown>
  tempo: Signal<GlassTempo | undefined>
}): SearchMotion {
  const { host, body, layers, active, open, disabled, layersAfter, live } = given
  const focused = signal(false)
  const hovered = signal(false)
  const { width, height } = measures(host, body)
  const droplets = computed(() => layers().slice(0, dropletsFit(width(), layers().length)))
  const waits = computed(() => (focused() || hovered()) && !active() && droplets().length > 0 && !disabled())
  const rested = rests(waits, layersAfter)
  const apart = computed(() => waits() && rested())
  const melting = melts(apart)
  const { leaving, shown } = shuts(open, live, host)
  const tempo = injectGlassTempo(given.tempo)
  return {
    quick: computed(() => tempo() === 'quick'),
    focused,
    hovered,
    droplets,
    apart,
    melting,
    leaving,
    shown,
    room: computed(() => droplets().length * (SEARCH_HEIGHT + SEARCH.gap)),
    goal: computed(() => SEARCH_HEIGHT + (open() && !melting() ? height() : 0)),
  }
}
