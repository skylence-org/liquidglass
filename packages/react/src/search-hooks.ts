import { RemoteAnswers, rowsOf, type Row, type SearchItem, type SearchLayer } from '@skylence-ai/liquidglass'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'

export type GlassSearchItem = SearchItem & {
  /** Default: its layer's icon. */
  icon?: ReactNode
}

export type GlassSearchLayer = SearchLayer<GlassSearchItem> & {
  /** The layer's droplet, its chip and the icon of its results. */
  icon: ReactNode
}

export type SearchRow = Row<GlassSearchItem, GlassSearchLayer>

/** A value that is yours when you pass it (controlled), and the component's own until then. `undefined` is not passed. */
export function useControlled<T>(
  value: T | undefined,
  initial: T,
  onChange: ((next: T) => void) | undefined,
): [T, (next: T) => void] {
  const [own, setOwn] = useState(initial)
  const controlled = value !== undefined
  const set = useCallback(
    (next: T): void => {
      if (!controlled) setOwn(next)
      onChange?.(next)
    },
    [controlled, onChange],
  )
  return [controlled ? value : own, set]
}

/** An effect with nothing to take off. */
export const NOTHING = (): void => undefined

const NONE: { rows: SearchRow[]; answered: ReadonlySet<GlassSearchLayer> } = { rows: [], answered: new Set() }

/**
 * The rows a query lists, from the layers' own items and from the layers that answer later (their answers
 * come back through `RemoteAnswers`: a rejected search is dropped, and nothing of a replaced one is taken).
 */
export function useRows(
  layers: readonly GlassSearchLayer[],
  chosen: GlassSearchLayer | null,
  query: string,
  limit: number,
): { rows: SearchRow[]; answered: ReadonlySet<GlassSearchLayer>; loading: boolean; active: boolean } {
  const [version, bump] = useReducer((n: number) => n + 1, 0)
  const remote = useMemo(() => new RemoteAnswers<GlassSearchItem>(bump), [])
  const active = query !== '' || chosen !== null
  const latest = useRef(layers)
  latest.current = layers
  const only = chosen?.value ?? null
  useEffect(() => {
    if (!active) {
      remote.clear()
      return NOTHING
    }
    remote.ask(latest.current, query, only)
    return () => {
      remote.cancel()
    }
  }, [remote, active, query, only])
  const found = useMemo(
    () => (active ? rowsOf(layers, chosen, query, remote.answers, limit) : NONE),
    // `version`: what a layer sent has come in (the map is changed in place).
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [active, layers, chosen, query, limit, remote, version],
  )
  return { rows: found.rows, answered: found.answered, loading: remote.waiting > 0, active }
}

/** The empty field waited on, under focus or the pointer, for `after` ms: then true (its layers bud off). */
export function useRested(waitable: boolean, after: number): boolean {
  const [rested, setRested] = useState(false)
  useEffect(() => {
    if (!waitable) {
      setRested(false)
      return NOTHING
    }
    const id = setTimeout(
      () => {
        setRested(true)
      },
      Math.max(0, after),
    )
    return () => {
      clearTimeout(id)
    }
  }, [waitable, after])
  return rested
}

/** Whether the element in `ref` or something in it has focus, and whether a mouse is over it. */
export function useAttention(): {
  focused: boolean
  hovered: boolean
  props: {
    onFocus: () => void
    onBlur: (e: { currentTarget: Element; relatedTarget: EventTarget | null }) => void
    onPointerEnter: (e: { pointerType: string }) => void
    onPointerLeave: () => void
  }
} {
  const [focused, setFocused] = useState(false)
  const [hovered, setHovered] = useState(false)
  return {
    focused,
    hovered,
    props: {
      onFocus: () => {
        setFocused(true)
      },
      onBlur: (e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setFocused(false)
      },
      onPointerEnter: (e) => {
        if (e.pointerType === 'mouse') setHovered(true)
      },
      onPointerLeave: () => {
        setHovered(false)
      },
    },
  }
}

/** The width of the host and the height of the results under the field, kept as the page changes them. */
export function useMeasure(
  host: React.RefObject<HTMLElement | null>,
  body: React.RefObject<HTMLElement | null>,
): { width: number; bodyHeight: number } {
  const [size, setSize] = useState({ width: 0, bodyHeight: 0 })
  useEffect(() => {
    const el = host.current
    const inner = body.current
    if (el === null || inner === null) return NOTHING
    // The host's own height rides a spring on every frame as it grows: the same sizes keep the render.
    const measure = (): void => {
      const width = el.offsetWidth
      const bodyHeight = inner.offsetHeight
      setSize((was) => (was.width === width && was.bodyHeight === bodyHeight ? was : { width, bodyHeight }))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    watch.observe(inner)
    return () => {
      watch.disconnect()
    }
  }, [host, body])
  return size
}
