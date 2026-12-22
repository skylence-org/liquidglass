import { dropletsFit, SEARCH, SEARCH_HEIGHT } from '@skylence-ai/liquidglass'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  watch,
  type ComputedRef,
  type Ref,
  type ShallowRef,
  type WatchSource,
} from 'vue'

import type { GlassSearchLayer, SearchRow } from './search-state.ts'

/** True once `waits` has been true for `after` ms; false as soon as it is not. */
function useRested(waits: WatchSource<boolean>, after: () => number): Readonly<Ref<boolean>> {
  const rested = shallowRef(false)
  watch([waits, after] as const, ([on, ms], _old, onCleanup) => {
    if (!on) {
      rested.value = false
      return
    }
    const id = setTimeout(
      () => {
        rested.value = true
      },
      Math.max(0, ms),
    )
    onCleanup(() => {
      clearTimeout(id)
    })
  })
  return rested
}

/** True for `SEARCH.meltMs` after the droplets start to go back in: the body is short of its end and the field waits for it. */
function useMelting(apart: ComputedRef<boolean>): Readonly<Ref<boolean>> {
  const melting = shallowRef(false)
  watch(apart, (now, _old, onCleanup) => {
    melting.value = !now
    if (now) return
    const id = setTimeout(() => {
      melting.value = false
    }, SEARCH.meltMs)
    onCleanup(() => {
      clearTimeout(id)
    })
  })
  return melting
}

export type Shown = { rows: SearchRow[]; chips: readonly GlassSearchLayer[]; root: boolean }

/** What the field shows while it shuts: its last results stay in the glass until the edge has cut them. */
function useShutting(
  open: ComputedRef<boolean>,
  live: ComputedRef<Shown>,
  host: Readonly<ShallowRef<HTMLElement | null>>,
): { leaving: Readonly<Ref<boolean>>; shown: ComputedRef<Shown> } {
  const leaving = shallowRef(false)
  const last = shallowRef(live.value)
  const done = (): void => {
    leaving.value = false
  }
  watch([open, live] as const, ([now, shown], [was]) => {
    if (now) last.value = shown
    if (now !== was) leaving.value = !now
  })
  watch(
    leaving,
    (on, _old, onCleanup) => {
      const el = host.value
      if (!on || el === null) return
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
    },
    { flush: 'post' },
  )
  return { leaving, shown: computed(() => (open.value ? live.value : last.value)) }
}

/** The width of the host and the height of the results under the field, kept as the page changes them. */
function useMeasure(
  host: Readonly<ShallowRef<HTMLElement | null>>,
  body: Readonly<ShallowRef<HTMLElement | null>>,
): { width: Readonly<Ref<number>>; bodyHeight: Readonly<Ref<number>> } {
  const width = shallowRef(0)
  const bodyHeight = shallowRef(0)
  let watching: ResizeObserver | undefined
  onMounted(() => {
    const el = host.value
    const inner = body.value
    if (el === null || inner === null) return
    const measure = (): void => {
      width.value = el.offsetWidth
      bodyHeight.value = inner.offsetHeight
    }
    measure()
    watching = new ResizeObserver(measure)
    watching.observe(el)
    watching.observe(inner)
  })
  onBeforeUnmount(() => watching?.disconnect())
  return { width, bodyHeight }
}

export type SearchMotion = {
  host: ShallowRef<HTMLDivElement | null>
  body: ShallowRef<HTMLDivElement | null>
  /** Whether the field or something in it has focus, and whether a mouse is over it: the root's listeners say. */
  focused: Ref<boolean>
  hovered: Ref<boolean>
  droplets: ComputedRef<readonly GlassSearchLayer[]>
  /** The layers are out as droplets. */
  apart: ComputedRef<boolean>
  /** The droplets are on their way back in: the field waits for them before it opens. */
  melting: Readonly<Ref<boolean>>
  leaving: Readonly<Ref<boolean>>
  /** What the field shows: its results, or the last it had while it shuts. */
  shown: ComputedRef<Shown>
  /** The room the droplets take at the field's end (px). */
  room: ComputedRef<number>
  /** The field's height with its results (px): the glass grows to it. */
  goal: ComputedRef<number>
}

/**
 * How the field moves: the layers that bud off once the empty field has been waited on, the field's height (the
 * goal its glass grows to) and the results it keeps while it shuts.
 */
export function useSearchMotion(given: {
  layers: () => readonly GlassSearchLayer[]
  active: ComputedRef<boolean>
  open: ComputedRef<boolean>
  disabled: () => boolean
  layersAfter: () => number
  live: ComputedRef<Shown>
}): SearchMotion {
  const { layers, active, open, disabled, layersAfter, live } = given
  const host = shallowRef<HTMLDivElement | null>(null)
  const body = shallowRef<HTMLDivElement | null>(null)
  const focused = shallowRef(false)
  const hovered = shallowRef(false)
  const { width, bodyHeight } = useMeasure(host, body)
  const droplets = computed(() => layers().slice(0, dropletsFit(width.value, layers().length)))
  const waits = computed(
    () => (focused.value || hovered.value) && !active.value && droplets.value.length > 0 && !disabled(),
  )
  const rested = useRested(waits, layersAfter)
  const apart = computed(() => waits.value && rested.value)
  const melting = useMelting(apart)
  const { leaving, shown } = useShutting(open, live, host)
  return {
    host,
    body,
    focused,
    hovered,
    droplets,
    apart,
    melting,
    leaving,
    shown,
    room: computed(() => droplets.value.length * (SEARCH_HEIGHT + SEARCH.gap)),
    goal: computed(() => SEARCH_HEIGHT + (open.value && !melting.value ? bodyHeight.value : 0)),
  }
}
