import { SEARCH } from '@skylence-ai/liquidglass'
import { defineComponent, h, onBeforeUnmount, onMounted, shallowRef, type VNode } from 'vue'

import type { GlassSearchItem, GlassSearchLayer, SearchRow } from './search-state.ts'

/** What draws a layer's icon, or one of its results' (`item`): the field's `icon` slot. */
export type Icon = (of: { layer: GlassSearchLayer; item?: GlassSearchItem | undefined }) => VNode[]

/** The magnifying glass at the field's start. */
export const lens = (): VNode =>
  h(
    'svg',
    {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      'data-glass-lens': '',
    },
    [h('circle', { cx: '11', cy: '11', r: '7' }), h('path', { d: 'm20 20-3.5-3.5' })],
  )

/** A result's icon, label, description and (listing every layer) its layer's name. */
export const line = ({ item, layer }: SearchRow, named: boolean, icon: Icon): VNode[] => [
  h('span', { 'aria-hidden': 'true', 'data-glass-icon': '' }, icon({ layer, item })),
  h('span', { 'data-glass-text': '' }, [
    h('span', { 'data-glass-label': '' }, item.label),
    ...(item.description === undefined ? [] : [h('span', { 'data-glass-description': '' }, item.description)]),
  ]),
  ...(named ? [h('span', { 'data-glass-layer-name': '' }, layer.label)] : []),
]

/**
 * A layer as a droplet at the field's end, with `from` droplets after it. The glass draws it (it is a
 * `data-glass-drop` child of the host) and tells this button where its droplet is (`--glass-drop-*`): the button
 * rides with it, and its icon fades up, grows from its centre and clears as the droplet lands.
 */
export const droplet = (
  layer: GlassSearchLayer,
  {
    from,
    apart,
    disabled,
    icon,
    pick,
  }: {
    from: number
    apart: boolean
    disabled: boolean
    icon: Icon
    pick: (layer: string) => void
  },
): VNode =>
  h(
    'button',
    {
      key: layer.value,
      type: 'button',
      'data-glass-drop': '',
      'aria-label': layer.label,
      title: layer.label,
      'aria-pressed': 'false',
      'aria-hidden': apart ? undefined : 'true',
      tabindex: apart ? 0 : -1,
      disabled,
      onClick: () => {
        pick(layer.value)
      },
      style: { insetInlineEnd: from === 0 ? '0' : `${from * (48 + SEARCH.gap)}px` },
    },
    [
      h('span', { 'aria-hidden': 'true', 'data-glass-fallback': '' }),
      h('span', { 'aria-hidden': 'true', 'data-glass-icon': '' }, icon({ layer })),
    ],
  )

/** The layers that answered, as chips: a press narrows the search to one. */
export const chips = (
  layers: readonly GlassSearchLayer[],
  { open, icon, pick }: { open: boolean; icon: Icon; pick: (layer: string) => void },
): VNode | null =>
  layers.length < 2
    ? null
    : h(
        'div',
        { 'data-glass-chips': '' },
        layers.map((layer) =>
          h(
            'button',
            {
              key: layer.value,
              type: 'button',
              'data-glass-pick': '',
              'aria-pressed': 'false',
              tabindex: open ? 0 : -1,
              onClick: () => {
                pick(layer.value)
              },
            },
            [...icon({ layer }), layer.label],
          ),
        ),
      )

/**
 * The placeholder is the field's own text (not the input's), so one too long for the field can flow through
 * it without end, as a marquee does (two copies, sliding by one), measured against the room the text has,
 * which narrows as the droplets come out.
 */
export const Placeholder = defineComponent({
  name: 'GlassSearchPlaceholder',
  props: {
    text: { type: String, required: true },
    hidden: Boolean,
  },
  setup(props) {
    const box = shallowRef<HTMLSpanElement | null>(null)
    const sizer = shallowRef<HTMLSpanElement | null>(null)
    /** The text's width while it is too long for the field, else 0. */
    const flow = shallowRef(0)
    let watching: ResizeObserver | undefined
    onMounted(() => {
      const room = box.value
      const own = sizer.value
      if (room === null || own === null) return
      watching = new ResizeObserver(() => {
        flow.value = own.offsetWidth > room.clientWidth + 0.5 ? own.offsetWidth : 0
      })
      watching.observe(room)
      watching.observe(own)
    })
    onBeforeUnmount(() => watching?.disconnect())
    const shown = (): VNode | string => {
      if (flow.value === 0) return props.text
      const seconds = ((flow.value + SEARCH.flowGap) / Math.max(1, SEARCH.flowSpeed)).toFixed(2)
      return h(
        'span',
        { 'data-glass-marquee': '', style: { '--glass-marquee-duration': `${seconds}s` } },
        [0, 1].map((half) => h('span', { key: half, style: { paddingInlineEnd: `${SEARCH.flowGap}px` } }, props.text)),
      )
    }
    return () =>
      h(
        'span',
        {
          ref: box,
          'aria-hidden': 'true',
          'data-glass-placeholder': '',
          'data-glass-flowing': flow.value > 0 && !props.hidden ? '' : undefined,
        },
        [h('span', { ref: sizer, 'data-glass-sizer': '' }, props.text), props.hidden ? null : shown()],
      )
  },
})
