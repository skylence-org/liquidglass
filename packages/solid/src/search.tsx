import { SEARCH_HEIGHT, SEARCH_OPTICS, searchStatus, type GlassTempo } from '@skylence-ai/liquidglass'
import {
  createMemo,
  createSignal,
  createUniqueId,
  mergeProps,
  splitProps,
  untrack,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { hear } from './field.ts'
import { Keyed } from './keyed.tsx'
import { FieldRow, Results } from './search-field.tsx'
import { useSearchMotion } from './search-motion.ts'
import { Droplet } from './search-parts.tsx'
import { useSearchState, type GlassSearchItem, type GlassSearchLayer } from './search-state.ts'
import { useGlassTempo } from './use-glass-tempo.ts'
import { useGlass, type UseGlassOptions } from './use-glass.ts'

export type { GlassSearchItem, GlassSearchLayer } from './search-state.ts'

export type GlassSearchProps = Omit<ComponentProps<'div'>, 'children' | 'role'> & {
  /** The layers the field looks in. A droplet and a chip each: pressing one narrows the search to it. */
  layers: readonly GlassSearchLayer[]
  /** The field's accessible name. */
  label: string
  placeholder?: string | undefined
  /** The name the typed text is submitted under, in a form. */
  name?: string | undefined
  disabled?: boolean | undefined
  /** Runs when a result is chosen: Enter on the highlighted one, or a press. Return a promise and the field empties once it has settled (unless something was typed meanwhile); a failed one keeps the text. */
  onAction?: ((item: GlassSearchItem, layer: GlassSearchLayer) => unknown) | undefined
  /** The text typed, for a field its owner keeps (with `onQueryChange`). */
  query?: string | undefined
  /** The text it starts with, for a field of its own. */
  defaultQuery?: string | undefined
  onQueryChange?: ((query: string) => void) | undefined
  /** The layer the field looks in alone (its `value`; `null`: every layer), for a field its owner keeps (with `onLayerChange`). */
  layer?: string | null | undefined
  /** The layer it starts in, for a field of its own. */
  defaultLayer?: string | null | undefined
  onLayerChange?: ((layer: string | null) => void) | undefined
  /** How long the empty field waits, under focus or the pointer, before its layers bud off, in ms. Default 2000. */
  layersAfter?: number | undefined
  /** Play the field's arrival when it mounts: it comes in a little large, out of a blur. Default false. */
  arrive?: boolean | undefined
  /** Shown when nothing matches. */
  empty?: JSX.Element
  /** What a screen reader is told of the results, given how many there are (0 too). Default: `No results`, `1 result`, `2 results`. */
  status?: ((results: number) => string) | undefined
  /** The most results listed at once. Default 50. */
  limit?: number | undefined
  /** Glass look. Default `clear`; `tinted` is the field's own background colour. */
  material?: UseGlassOptions['material']
  /** Clear glass: how much tint covers the backdrop (0 to 1, default 0.74). */
  tint?: number | undefined
  /** Clear glass: how much the backdrop is frosted, in px like CSS `blur()` (default 3.5). */
  blur?: number | undefined
  /** Fine-tuning of the glass, merged over the field's own. */
  optics?: UseGlassOptions['optics']
  /** `quick`: the field grows into its results in 250 ms and shuts in 200, not in about 640 ms and 1.6 s. Default: the page's tempo. */
  tempo?: GlassTempo | undefined
  /** The image or canvas under the field, a function that returns it, or a CSS selector: the glass draws itself from it (the webgl2 tier). */
  backdrop?: UseGlassOptions['backdrop']
  /** The highest tier to use. */
  tier?: UseGlassOptions['tier']
}

/**
 * A search field made of glass, after Liquid Glass UI's GlassSearch: it looks in several layers at once (apps,
 * files, people: whatever you name) and opens into its results, one body of glass throughout. Left empty under
 * focus or the pointer it lets its layers out as droplets at its end; typing melts them back in, ranks what the
 * layers have, and completes the text with the best match (Tab or the right arrow take it). It is a combobox
 * over a native `<input>`: the arrow keys move through the results, Enter runs the highlighted one, Escape
 * empties the field, Backspace in the empty field lets a chosen layer go.
 *
 * The field's width is yours (a class or a style: it is 20 rem, at most the room it has, until you say
 * otherwise). Where the glass cannot draw it, `glass.css` gives it a frosted look with round buttons.
 */
export function GlassSearch(props: GlassSearchProps): JSX.Element {
  const [local, heard, rest] = splitProps(
    mergeProps(
      { layersAfter: 2000, empty: 'No results', status: searchStatus, limit: 50, tint: 0.74, blur: 3.5 } as const,
      props,
    ),
    [
      'layers',
      'label',
      'placeholder',
      'name',
      'disabled',
      'onAction',
      'query',
      'defaultQuery',
      'onQueryChange',
      'layer',
      'defaultLayer',
      'onLayerChange',
      'layersAfter',
      'arrive',
      'empty',
      'status',
      'limit',
      'material',
      'tint',
      'blur',
      'optics',
      'tempo',
      'backdrop',
      'tier',
    ],
    ['onFocusIn', 'onFocusOut', 'onPointerEnter', 'onPointerLeave'],
  )
  const id = `glass-search-${createUniqueId()}`
  const [host, setHost] = createSignal<HTMLDivElement>()
  const [body, setBody] = createSignal<HTMLDivElement>()
  let input: HTMLInputElement | undefined
  // Read once for each change: layers written in place are others every time they are read.
  const layers = createMemo(() => local.layers)
  const disabled = (): boolean => local.disabled === true
  const s = useSearchState(
    {
      layers,
      limit: () => local.limit,
      query: () => local.query,
      layer: () => local.layer,
      defaultQuery: untrack(() => local.defaultQuery ?? ''),
      defaultLayer: untrack(() => local.defaultLayer ?? null),
      onQuery: (query) => local.onQueryChange?.(query),
      onLayer: (layer) => local.onLayerChange?.(layer),
      act: (item, layer) => local.onAction?.(item, layer),
    },
    () => input,
  )
  const tempo = useGlassTempo(() => local.tempo)
  const quick = (): boolean => tempo() === 'quick'
  const m = useSearchMotion({
    host,
    body,
    layers,
    active: s.active,
    open: s.open,
    disabled,
    layersAfter: () => local.layersAfter,
    live: createMemo(() => ({ rows: s.rows(), chips: s.chips(), root: s.chosen() === null })),
  })
  useGlass(host, () => ({
    kind: 'field',
    material: local.material,
    tint: local.tint,
    blur: local.blur,
    backdrop: local.backdrop,
    tier: local.tier,
    restHeight: SEARCH_HEIGHT,
    optics: { ...SEARCH_OPTICS, ...local.optics, dark: { ...SEARCH_OPTICS.dark, ...local.optics?.dark } },
  }))
  const status = (): string => (s.open() && !s.loading() ? local.status(s.rows().length) : '')
  const listId = `${id}-list`
  const optionId = (key: string): string => `${id}-${key}`
  return (
    <div
      role="search"
      {...rest}
      data-glass-search=""
      data-glass-arrive={local.arrive === true ? '' : undefined}
      data-disabled={disabled() ? '' : undefined}
      data-open={s.open() || m.leaving() ? '' : undefined}
      onFocusIn={(event) => {
        m.setFocused(true)
        hear(heard.onFocusIn, event)
      }}
      onFocusOut={(event) => {
        const { currentTarget: root, relatedTarget: to } = event
        if (!(to instanceof Node && root.contains(to))) m.setFocused(false)
        hear(heard.onFocusOut, event)
      }}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') m.setHovered(true)
        hear(heard.onPointerEnter, event)
      }}
      onPointerLeave={(event) => {
        m.setHovered(false)
        hear(heard.onPointerLeave, event)
      }}
    >
      <div
        ref={(node) => {
          setHost(node)
        }}
        data-glass=""
        data-glass-field=""
        data-glass-material={local.material === 'tinted' ? 'tinted' : undefined}
        data-glass-apart={m.apart() ? '' : undefined}
        data-glass-tempo={quick() ? 'quick' : undefined}
        data-state={s.open() ? 'open' : 'closed'}
        style={{ '--glass-search-height': String(m.goal()) }}
        // A press on the field's own glass (not on a button or a result) goes to the text.
        onPointerDown={(event) => {
          if (disabled() || event.target.closest('button, input, [role="option"]') !== null) return
          event.preventDefault()
          input?.focus()
        }}
      >
        <div data-glass-clip="">
          <FieldRow
            s={s}
            m={m}
            label={local.label}
            listId={listId}
            optionId={optionId}
            quick={quick()}
            name={local.name}
            disabled={disabled()}
            placeholder={local.placeholder}
            input={(node) => {
              input = node
            }}
          />
          <Results
            s={s}
            m={m}
            label={local.label}
            listId={listId}
            optionId={optionId}
            empty={local.empty}
            body={(node) => {
              setBody(node)
            }}
          />
        </div>
        <Keyed each={m.droplets()} by={(layer) => layer.value}>
          {(layer, index) => (
            <Droplet
              layer={layer()}
              from={m.droplets().length - 1 - index()}
              apart={m.apart()}
              disabled={disabled()}
              onPick={() => {
                s.pick(layer().value)
              }}
            />
          )}
        </Keyed>
      </div>
      <div role="status" aria-live="polite" data-glass-sr="">
        {status()}
      </div>
    </div>
  )
}
