import { dropletsFit, SEARCH, SEARCH_HEIGHT } from '@skylence-ai/liquidglass'
import { useEffect, useRef, useState, type RefObject } from 'react'

import { NOTHING, useAttention, useMeasure, useRested, type GlassSearchLayer, type SearchRow } from './search-hooks.ts'

/** True for `SEARCH.meltMs` after the droplets start to go back in: the body is short of its end and the field waits for it. */
function useMelting(apart: boolean): boolean {
  const [wasApart, setWasApart] = useState(apart)
  const [melting, setMelting] = useState(false)
  if (wasApart !== apart) {
    setWasApart(apart)
    setMelting(!apart)
  }
  useEffect(() => {
    if (!melting) return NOTHING
    const id = setTimeout(() => {
      setMelting(false)
    }, SEARCH.meltMs)
    return () => {
      clearTimeout(id)
    }
  }, [melting])
  return melting
}

export type Shown = { rows: SearchRow[]; chips: readonly GlassSearchLayer[]; root: boolean }

/** What the field shows while it shuts: its last results stay in the glass until the edge has cut them. */
function useShutting(
  open: boolean,
  live: Shown,
  host: RefObject<HTMLElement | null>,
): { leaving: boolean; shown: Shown } {
  const [was, setWas] = useState(open)
  const [leaving, setLeaving] = useState(false)
  if (was !== open) {
    setWas(open)
    setLeaving(!open)
  }
  const last = useRef(live)
  if (open) last.current = live
  useEffect(() => {
    const el = host.current
    if (open || !leaving || el === null) return NOTHING
    const done = (): void => {
      setLeaving(false)
    }
    // Reduced motion, or shut before it ever grew (emptied while its droplets melted back in): nothing will end.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || el.offsetHeight <= SEARCH_HEIGHT + 0.5) {
      done()
      return NOTHING
    }
    const ended = (e: Event): void => {
      if (e.target === el && (!(e instanceof TransitionEvent) || e.propertyName === 'height')) done()
    }
    el.addEventListener('glass-settle', ended)
    el.addEventListener('transitionend', ended)
    return () => {
      el.removeEventListener('glass-settle', ended)
      el.removeEventListener('transitionend', ended)
    }
  }, [open, leaving, host])
  return { leaving, shown: open ? live : last.current }
}

export type SearchMotion = {
  host: RefObject<HTMLDivElement | null>
  body: RefObject<HTMLDivElement | null>
  attention: ReturnType<typeof useAttention>['props']
  quick: boolean
  droplets: readonly GlassSearchLayer[]
  /** The layers are out as droplets. */
  apart: boolean
  /** The droplets are on their way back in: the field waits for them before it opens. */
  melting: boolean
  leaving: boolean
  /** What the field shows: its results, or the last it had while it shuts. */
  shown: Shown
  /** The room the droplets take at the field's end (px). */
  room: number
  /** The field's height with its results (px): the glass grows to it. */
  goal: number
}

/**
 * How the field moves: the layers that bud off once the empty field has been waited on, the field's height (the
 * goal its glass grows to) and the results it keeps while it shuts.
 */
export function useSearchMotion(
  layers: readonly GlassSearchLayer[],
  {
    active,
    open,
    disabled,
    layersAfter,
    quick,
    live,
  }: { active: boolean; open: boolean; disabled: boolean; layersAfter: number; quick: boolean; live: Shown },
): SearchMotion {
  const host = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const { width, bodyHeight } = useMeasure(host, body)
  const attention = useAttention()
  const droplets = layers.slice(0, dropletsFit(width, layers.length))
  const waitable = (attention.focused || attention.hovered) && !active && droplets.length > 0 && !disabled
  const rested = useRested(waitable, layersAfter)
  const apart = waitable && rested
  const melting = useMelting(apart)
  const { leaving, shown } = useShutting(open, live, host)
  return {
    host,
    body,
    attention: attention.props,
    quick,
    droplets,
    apart,
    melting,
    leaving,
    shown,
    /** The room the droplets take at the field's end. */
    room: droplets.length * (SEARCH_HEIGHT + SEARCH.gap),
    /** The field's height with its results (the glass grows to it). */
    goal: SEARCH_HEIGHT + (open && !melting ? bodyHeight : 0),
  }
}
