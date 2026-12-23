import { SEARCH_HEIGHT, SEARCH_OPTICS, searchStatus, type GlassTempo } from '@skylence-ai/liquidglass'
import { computed, defineComponent, h, mergeProps, useId, type SlotsType } from 'vue'

import { useControlled } from './field.ts'
import { cardProps, carries, glassProps, optional, withDefault, type PropsOf } from './props.ts'
import { fieldRow, results, type Field } from './search-field.ts'
import { useSearchMotion } from './search-motion.ts'
import { droplet, type Icon } from './search-parts.ts'
import { useSearchState, type GlassSearchItem, type GlassSearchLayer } from './search-state.ts'
import { useGlassTempo } from './use-glass-tempo.ts'
import { useGlass } from './use-glass.ts'

export type { GlassSearchItem, GlassSearchLayer } from './search-state.ts'

/**
 * A search field made of glass, after Liquid Glass UI's GlassSearch: it looks in several layers at once (apps,
 * files, people: whatever you name) and opens into its results, one body of glass throughout. Left empty under
 * focus or the pointer it lets its layers out as droplets at its end; typing melts them back in, ranks what the
 * layers have, and completes the text with the best match (Tab or the right arrow take it). It is a combobox
 * over a native `<input>`: the arrow keys move through the results, Enter runs the highlighted one, Escape
 * empties the field, Backspace in the empty field lets a chosen layer go.
 *
 * The `icon` slot draws a layer's icon (its droplet and its chip) and, given the `item` too, a result's; the `empty`
 * slot is what shows when nothing matches. The field's width is yours (a class or a style: it is 20 rem, at most
 * the room it has, until you say otherwise). Where the glass cannot draw it, `glass.css` gives it a frosted look
 * with round buttons. Attributes and listeners go to the outer `<div>`; a ref to the component has the `input`.
 */
export const GlassSearch = defineComponent({
  name: 'GlassSearch',
  inheritAttrs: false,
  props: {
    /** The layers the field looks in. A droplet and a chip each: pressing one narrows the search to it. */
    layers: { type: optional<readonly GlassSearchLayer[]>(Array).type, required: true },
    /** The field's accessible name. */
    label: { type: String, required: true },
    placeholder: optional<string>(String),
    /** The name the typed text is submitted under, in a form. */
    name: optional<string>(String),
    disabled: Boolean,
    /** Runs when a result is chosen (`@action`): Enter on the highlighted one, or a press. Return a promise and the field empties once it has settled (unless something was typed meanwhile); a failed one keeps the text. */
    onAction: optional<(item: GlassSearchItem, layer: GlassSearchLayer) => unknown>(Function),
    /** The text typed, for a field its owner keeps (`v-model:query`, or with `queryChange`). */
    query: optional<string>(String),
    /** The text it starts with, for a field of its own. */
    defaultQuery: withDefault<string>(String, ''),
    /** The layer the field looks in alone (its `value`; `null`: every layer), for a field its owner keeps (`v-model:layer`, or with `layerChange`). */
    layer: optional<string | null>([String, null]),
    /** The layer it starts in, for a field of its own. */
    defaultLayer: withDefault<string | null>([String, null], null),
    /** How long the empty field waits, under focus or the pointer, before its layers bud off, in ms. Default 2000. */
    layersAfter: withDefault<number>(Number, 2000),
    /** Play the field's arrival when it mounts: it comes in a little large, out of a blur. Default false. */
    arrive: Boolean,
    /** Shown when nothing matches (or the `empty` slot). */
    empty: withDefault<string>(String, 'No results'),
    /** What a screen reader is told of the results, given how many there are (0 too). Default: `No results`, `1 result`, `2 results`. */
    status: withDefault<(results: number) => string>(Function, searchStatus),
    /** The most results listed at once. Default 50. */
    limit: withDefault<number>(Number, 50),
    /** Glass look. Default `clear`; `tinted` is the field's own background colour. */
    material: cardProps.material,
    /** Clear glass: how much tint covers the backdrop (0 to 1, default 0.74). */
    tint: withDefault<number>(Number, 0.74),
    /** Clear glass: how much the backdrop is frosted, in px like CSS `blur()` (default 3.5). */
    blur: withDefault<number>(Number, 3.5),
    /** Fine-tuning of the glass, merged over the field's own. */
    optics: cardProps.optics,
    /** `quick`: the field grows into its results in 250 ms and shuts in 200, not in about 640 ms and 1.6 s. Default: the page's tempo. */
    tempo: optional<GlassTempo>(String),
    /** The image or canvas under the field, a ref to it, or a CSS selector: the glass draws itself from it (the webgl2 tier). */
    backdrop: glassProps.backdrop,
    /** The highest tier to use. */
    tier: cardProps.tier,
  },
  emits: {
    'update:query': carries<string>(),
    queryChange: carries<string>(),
    'update:layer': carries<string | null>(),
    layerChange: carries<string | null>(),
  },
  // Vue's way to type the slots.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  slots: Object as SlotsType<{ icon: { layer: GlassSearchLayer; item?: GlassSearchItem | undefined }; empty: void }>,
  setup(props, { attrs, emit, expose, slots }) {
    const id = useId()
    const s = useSearchState({
      layers: () => props.layers,
      limit: () => props.limit,
      query: () => props.query,
      layer: () => props.layer,
      defaultQuery: props.defaultQuery,
      defaultLayer: props.defaultLayer,
      onQuery: (query) => {
        emit('update:query', query)
        emit('queryChange', query)
      },
      onLayer: (layer) => {
        emit('update:layer', layer)
        emit('layerChange', layer)
      },
      act: (item, layer) => props.onAction?.(item, layer),
    })
    const tempo = useGlassTempo(() => props.tempo)
    const quick = computed(() => tempo.value === 'quick')
    const m = useSearchMotion({
      layers: () => props.layers,
      active: s.active,
      open: s.open,
      disabled: () => props.disabled,
      layersAfter: () => props.layersAfter,
      live: computed(() => ({ rows: s.rows.value, chips: s.chips.value, root: s.chosen.value === null })),
    })
    const settle = useControlled(s.input, () => s.query.value)
    useGlass(m.host, () => ({
      kind: 'field',
      material: props.material,
      tint: props.tint,
      blur: props.blur,
      backdrop: props.backdrop,
      tier: props.tier,
      restHeight: SEARCH_HEIGHT,
      // Read on demand: optics written in place are a new object on every render, and useGlass hangs the glass on their content.
      get optics() {
        const { optics } = props
        return { ...SEARCH_OPTICS, ...optics, dark: { ...SEARCH_OPTICS.dark, ...optics?.dark } }
      },
    }))
    const icon: Icon = (of) => slots.icon?.(of) ?? []
    const field: Field = {
      s,
      m,
      props,
      quick,
      listId: `${id}-list`,
      optionId: (key) => `${id}-${key}`,
      first: s.query.value,
      changed: () => {
        s.setQuery(s.input.value?.value ?? '')
        void settle()
      },
      icon,
      empty: () => slots.empty?.() ?? props.empty,
    }

    const status = (): string => (s.open.value && !s.loading.value ? props.status(s.rows.value.length) : '')
    expose({ input: s.input })
    return () => {
      const { value: droplets } = m.droplets
      const { value: apart } = m.apart
      return h(
        'div',
        mergeProps({ role: 'search' }, attrs, {
          'data-glass-search': '',
          'data-glass-arrive': props.arrive ? '' : undefined,
          'data-disabled': props.disabled ? '' : undefined,
          'data-open': s.open.value || m.leaving.value ? '' : undefined,
          onFocusin: () => {
            m.focused.value = true
          },
          onFocusout: (event: FocusEvent) => {
            const { currentTarget: root, relatedTarget: to } = event
            if (!(root instanceof Node && to instanceof Node && root.contains(to))) m.focused.value = false
          },
          onPointerenter: (event: PointerEvent) => {
            if (event.pointerType === 'mouse') m.hovered.value = true
          },
          onPointerleave: () => {
            m.hovered.value = false
          },
        }),
        [
          h(
            'div',
            {
              ref: m.host,
              'data-glass': '',
              'data-glass-field': '',
              'data-glass-material': props.material === 'tinted' ? 'tinted' : undefined,
              'data-glass-apart': apart ? '' : undefined,
              'data-glass-tempo': quick.value ? 'quick' : undefined,
              'data-state': s.open.value ? 'open' : 'closed',
              style: { '--glass-search-height': String(m.goal.value) },
              // A press on the field's own glass (not on a button or a result) goes to the text.
              onPointerdown: (event: PointerEvent) => {
                const { target } = event
                if (
                  props.disabled ||
                  (target instanceof Element && target.closest('button, input, [role="option"]') !== null)
                )
                  return
                event.preventDefault()
                s.input.value?.focus()
              },
            },
            [
              h('div', { 'data-glass-clip': '' }, [fieldRow(field), results(field)]),
              ...droplets.map((layer, i) =>
                droplet(layer, {
                  from: droplets.length - 1 - i,
                  apart,
                  disabled: props.disabled,
                  icon,
                  pick: s.pick,
                }),
              ),
            ],
          ),
          h('div', { role: 'status', 'aria-live': 'polite', 'data-glass-sr': '' }, status()),
        ],
      )
    }
  },
})

export type GlassSearchProps = PropsOf<typeof GlassSearch>
