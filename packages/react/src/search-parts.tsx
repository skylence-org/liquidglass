import { SEARCH } from '@skylence-ai/liquidglass'
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'

import { NOTHING, type GlassSearchLayer, type SearchRow } from './search-hooks.ts'

const svg = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

/** The magnifying glass at the field's start. */
export function Lens(): ReactElement {
  return (
    <svg {...svg} data-glass-lens="">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

/** A result's icon, label, description and (listing every layer) its layer's name. */
export function Line({ row, named }: { row: SearchRow; named: boolean }): ReactElement {
  return (
    <>
      <span aria-hidden data-glass-icon="">
        {row.item.icon ?? row.layer.icon}
      </span>
      <span data-glass-text="">
        <span data-glass-label="">{row.item.label}</span>
        {row.item.description !== undefined && <span data-glass-description="">{row.item.description}</span>}
      </span>
      {named && <span data-glass-layer-name="">{row.layer.label}</span>}
    </>
  )
}

/**
 * A layer as a droplet at the field's end. The glass draws it (it is a `data-glass-drop` child of the host) and
 * tells this button where its droplet is (`--glass-drop-*`): the button rides with it, and its icon fades up,
 * grows from its centre and clears as the droplet lands.
 */
export function Droplet({
  layer,
  from,
  apart,
  disabled,
  onPick,
}: {
  layer: GlassSearchLayer
  /** How many droplets lie after this one. */
  from: number
  apart: boolean
  disabled: boolean
  onPick: () => void
}): ReactElement {
  return (
    <button
      type="button"
      data-glass-drop=""
      aria-label={layer.label}
      title={layer.label}
      aria-pressed="false"
      aria-hidden={apart ? undefined : true}
      tabIndex={apart ? 0 : -1}
      disabled={disabled}
      onClick={onPick}
      style={{ insetInlineEnd: from * (48 + SEARCH.gap) }}
    >
      <span aria-hidden data-glass-fallback="" />
      <span aria-hidden data-glass-icon="">
        {layer.icon}
      </span>
    </button>
  )
}

/** The layers that answered, as chips: a press narrows the search to one. */
export function Chips({
  layers,
  open,
  onPick,
}: {
  layers: readonly GlassSearchLayer[]
  open: boolean
  onPick: (layer: string) => void
}): ReactElement | null {
  if (layers.length < 2) return null
  return (
    <div data-glass-chips="">
      {layers.map((layer) => (
        <button
          key={layer.value}
          type="button"
          data-glass-pick=""
          aria-pressed="false"
          tabIndex={open ? 0 : -1}
          onClick={() => {
            onPick(layer.value)
          }}
        >
          {layer.icon}
          {layer.label}
        </button>
      ))}
    </div>
  )
}

/**
 * The placeholder is the field's own text (not the input's), so one too long for the field can flow through
 * it without end, as a marquee does (two copies, sliding by one), measured against the room the text has,
 * which narrows as the droplets come out.
 */
export function Placeholder({ text, hidden }: { text: string; hidden: boolean }): ReactElement {
  const box = useRef<HTMLSpanElement>(null)
  const sizer = useRef<HTMLSpanElement>(null)
  const [flow, setFlow] = useState(0)
  useEffect(() => {
    const room = box.current
    const own = sizer.current
    if (room === null || own === null) return NOTHING
    const measure = (): void => {
      setFlow(own.offsetWidth > room.clientWidth + 0.5 ? own.offsetWidth : 0)
    }
    const watch = new ResizeObserver(measure)
    watch.observe(room)
    watch.observe(own)
    return () => {
      watch.disconnect()
    }
  }, [])
  const seconds = ((flow + SEARCH.flowGap) / Math.max(1, SEARCH.flowSpeed)).toFixed(2)
  const duration: Record<`--${string}`, string> = { '--glass-marquee-duration': `${seconds}s` }
  let shown: ReactNode = text
  if (flow > 0) {
    shown = (
      <span data-glass-marquee="" style={duration}>
        {[0, 1].map((half) => (
          <span key={half} style={{ paddingInlineEnd: SEARCH.flowGap }}>
            {text}
          </span>
        ))}
      </span>
    )
  }
  return (
    <span ref={box} aria-hidden data-glass-placeholder="" data-glass-flowing={flow > 0 && !hidden ? '' : undefined}>
      <span ref={sizer} data-glass-sizer="">
        {text}
      </span>
      {hidden ? null : shown}
    </span>
  )
}
