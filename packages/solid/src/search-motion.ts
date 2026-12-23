import { dropletsFit, SEARCH, SEARCH_HEIGHT } from '@skylence-ai/liquidglass'
import {
  createComputed,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  untrack,
  type Accessor,
  type Setter,
} from 'solid-js'

import type { GlassSearchLayer, SearchRow } from './search-state.ts'

/** True once `waits` has been true for `after` ms; false as soon as it is not. */
function useRested(waits: Accessor<boolean>, after: Accessor<number>): Accessor<boolean> {
  const [rested, setRested] = createSignal(false)
  createEffect(() => {
    if (!waits()) {
      setRested(false)
      return
    }
    const id = setTimeout(
      () => {
        setRested(true)
      },
      Math.max(0, after()),
    )
    onCleanup(() => {
      clearTimeout(id)
    })
  })
  return rested
}

/** True for `SEARCH.meltMs` after the droplets start to go back in: the body is short of its end and the field waits for it. */
function useMelting(apart: Accessor<boolean>): Accessor<boolean> {
  const [melting, setMelting] = createSignal(false)
  // With the change itself, not after what it draws.
  createComputed(
    on(
      apart,
      (now) => {
        setMelting(!now)
        if (now) return
        const id = setTimeout(() => {
          setMelting(false)
        }, SEARCH.meltMs)
        onCleanup(() => {
          clearTimeout(id)
        })
      },
      { defer: true },
    ),
  )
  return melting
}

export type Shown = { rows: SearchRow[]; chips: readonly GlassSearchLayer[]; root: boolean }

/** What the field shows while it shuts: its last results stay in the glass until the edge has cut them. */
function useShutting(
  open: Accessor<boolean>,
  live: Accessor<Shown>,
  host: Accessor<HTMLElement | undefined>,
): { leaving: Accessor<boolean>; shown: Accessor<Shown> } {
  const [leaving, setLeaving] = createSignal(false)
  createComputed(
    on(
      open,
      (now) => {
        setLeaving(!now)
      },
      { defer: true },
    ),
  )
  const shown = createMemo<Shown>((last) => (open() ? live() : last), untrack(live))
  const done = (): void => {
    setLeaving(false)
  }
  createEffect(() => {
    const el = host()
    if (!leaving() || el === undefined) return
    // Reduced motion, or shut before it ever grew (emptied while its droplets melted back in): nothing will end.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || el.offsetHeight <= SEARCH_HEIGHT + 0.5) {
      done()
      return
    }
    const ended = (event: Event): void => {
      if (event.target === el && (!(event instanceof TransitionEvent) || event.propertyName === 'height')) done()
    }
    el.addEventListener('glass-settle', ended)
    el.addEventListener('transitionend', ended)
    onCleanup(() => {
      el.removeEventListener('glass-settle', ended)
      el.removeEventListener('transitionend', ended)
    })
  })
  return { leaving, shown }
}

/** The width of the host and the height of the results under the field, kept as the page changes them. */
function useMeasure(
  host: Accessor<HTMLElement | undefined>,
  body: Accessor<HTMLElement | undefined>,
): { width: Accessor<number>; bodyHeight: Accessor<number> } {
  const [width, setWidth] = createSignal(0)
  const [bodyHeight, setBodyHeight] = createSignal(0)
  onMount(() => {
    const el = host()
    const inner = body()
    if (el === undefined || inner === undefined) return
    const measure = (): void => {
      setWidth(el.offsetWidth)
      setBodyHeight(inner.offsetHeight)
    }
    measure()
    const watching = new ResizeObserver(measure)
    watching.observe(el)
    watching.observe(inner)
    onCleanup(() => {
      watching.disconnect()
    })
  })
  return { width, bodyHeight }
}

export type SearchMotion = {
  /** Whether the field or something in it has focus, and whether a mouse is over it: the root's listeners say. */
  setFocused: Setter<boolean>
  setHovered: Setter<boolean>
  droplets: Accessor<readonly GlassSearchLayer[]>
  /** The layers are out as droplets. */
  apart: Accessor<boolean>
  /** The droplets are on their way back in: the field waits for them before it opens. */
  melting: Accessor<boolean>
  leaving: Accessor<boolean>
  /** What the field shows: its results, or the last it had while it shuts. */
  shown: Accessor<Shown>
  /** The room the droplets take at the field's end (px). */
  room: Accessor<number>
  /** The field's height with its results (px): the glass grows to it. */
  goal: Accessor<number>
}

/**
 * How the field moves: the layers that bud off once the empty field has been waited on, the field's height (the
 * goal its glass grows to) and the results it keeps while it shuts.
 */
export function useSearchMotion(given: {
  host: Accessor<HTMLElement | undefined>
  body: Accessor<HTMLElement | undefined>
  layers: Accessor<readonly GlassSearchLayer[]>
  active: Accessor<boolean>
  open: Accessor<boolean>
  disabled: Accessor<boolean>
  layersAfter: Accessor<number>
  live: Accessor<Shown>
}): SearchMotion {
  const { host, body, layers, active, open, disabled, layersAfter, live } = given
  const [focused, setFocused] = createSignal(false)
  const [hovered, setHovered] = createSignal(false)
  const { width, bodyHeight } = useMeasure(host, body)
  const droplets = createMemo(() => layers().slice(0, dropletsFit(width(), layers().length)))
  const waits = createMemo(() => (focused() || hovered()) && !active() && droplets().length > 0 && !disabled())
  const rested = useRested(waits, layersAfter)
  const apart = createMemo(() => waits() && rested())
  const melting = useMelting(apart)
  const { leaving, shown } = useShutting(open, live, host)
  return {
    setFocused,
    setHovered,
    droplets,
    apart,
    melting,
    leaving,
    shown,
    room: () => droplets().length * (SEARCH_HEIGHT + SEARCH.gap),
    goal: () => SEARCH_HEIGHT + (open() && !melting() ? bodyHeight() : 0),
  }
}
