import { SEARCH } from '@skylence-ai/liquidglass'
import { createSignal, For, onCleanup, onMount, Show, type JSX } from 'solid-js'
import { Dynamic } from 'solid-js/web'

import { Keyed } from './keyed.tsx'
import type { GlassSearchLayer, SearchRow } from './search-state.ts'

/** The magnifying glass at the field's start. */
export function Lens(): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      data-glass-lens=""
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

/** A result's icon, label, description and (listing every layer) its layer's name. */
export function Line(props: { row: SearchRow; named: boolean }): JSX.Element {
  return (
    <>
      <span aria-hidden="true" data-glass-icon="">
        <Dynamic component={props.row.item.icon ?? props.row.layer.icon} />
      </span>
      <span data-glass-text="">
        <span data-glass-label="">{props.row.item.label}</span>
        <Show when={props.row.item.description !== undefined}>
          <span data-glass-description="">{props.row.item.description}</span>
        </Show>
      </span>
      <Show when={props.named}>
        <span data-glass-layer-name="">{props.row.layer.label}</span>
      </Show>
    </>
  )
}

/**
 * A layer as a droplet at the field's end. The glass draws it (it is a `data-glass-drop` child of the host) and
 * tells this button where its droplet is (`--glass-drop-*`): the button rides with it, and its icon fades up,
 * grows from its centre and clears as the droplet lands.
 */
export function Droplet(props: {
  layer: GlassSearchLayer
  /** How many droplets lie after this one. */
  from: number
  apart: boolean
  disabled: boolean
  onPick: () => void
}): JSX.Element {
  return (
    <button
      type="button"
      data-glass-drop=""
      aria-label={props.layer.label}
      title={props.layer.label}
      aria-pressed="false"
      aria-hidden={props.apart ? undefined : 'true'}
      tabindex={props.apart ? 0 : -1}
      disabled={props.disabled}
      onClick={() => {
        props.onPick()
      }}
      style={{ 'inset-inline-end': `${props.from * (48 + SEARCH.gap)}px` }}
    >
      <span aria-hidden="true" data-glass-fallback="" />
      <span aria-hidden="true" data-glass-icon="">
        <Dynamic component={props.layer.icon} />
      </span>
    </button>
  )
}

/** The layers that answered, as chips: a press narrows the search to one. */
export function Chips(props: {
  layers: readonly GlassSearchLayer[]
  open: boolean
  onPick: (layer: string) => void
}): JSX.Element {
  return (
    <Show when={props.layers.length > 1}>
      <div data-glass-chips="">
        <Keyed each={props.layers} by={(layer) => layer.value}>
          {(layer) => (
            <button
              type="button"
              data-glass-pick=""
              aria-pressed="false"
              tabindex={props.open ? 0 : -1}
              onClick={() => {
                props.onPick(layer().value)
              }}
            >
              <Dynamic component={layer().icon} />
              {layer().label}
            </button>
          )}
        </Keyed>
      </div>
    </Show>
  )
}

/**
 * The placeholder is the field's own text (not the input's), so one too long for the field can flow through
 * it without end, as a marquee does (two copies, sliding by one), measured against the room the text has,
 * which narrows as the droplets come out.
 */
export function Placeholder(props: { text: string; hidden: boolean }): JSX.Element {
  let box: HTMLSpanElement | undefined
  let sizer: HTMLSpanElement | undefined
  /** The text's width while it is too long for the field, else 0. */
  const [flow, setFlow] = createSignal(0)
  onMount(() => {
    const [room, own] = [box, sizer]
    if (room === undefined || own === undefined) return
    const watching = new ResizeObserver(() => {
      setFlow(own.offsetWidth > room.clientWidth + 0.5 ? own.offsetWidth : 0)
    })
    watching.observe(room)
    watching.observe(own)
    onCleanup(() => {
      watching.disconnect()
    })
  })
  const seconds = (): string => ((flow() + SEARCH.flowGap) / Math.max(1, SEARCH.flowSpeed)).toFixed(2)
  return (
    <span
      ref={(node) => {
        box = node
      }}
      aria-hidden="true"
      data-glass-placeholder=""
      data-glass-flowing={flow() > 0 && !props.hidden ? '' : undefined}
    >
      <span
        ref={(node) => {
          sizer = node
        }}
        data-glass-sizer=""
      >
        {props.text}
      </span>
      <Show when={!props.hidden}>
        <Show when={flow() > 0} fallback={props.text}>
          <span data-glass-marquee="" style={{ '--glass-marquee-duration': `${seconds()}s` }}>
            <For each={[0, 1]}>
              {() => <span style={{ 'padding-inline-end': `${SEARCH.flowGap}px` }}>{props.text}</span>}
            </For>
          </span>
        </Show>
      </Show>
    </span>
  )
}
