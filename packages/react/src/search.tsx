import {
  SEARCH_HEIGHT,
  SEARCH_OPTICS,
  searchStatus,
  type GlassMaterial,
  type GlassOptics,
} from '@skylence-ai/liquidglass'
import {
  useId,
  useMemo,
  type ComponentPropsWithoutRef,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'

import type { GlassSearchItem, GlassSearchLayer } from './search-hooks.ts'
import { useSearchMotion } from './search-motion.ts'
import { FieldRow, Results } from './search-field.tsx'
import { Droplet } from './search-parts.tsx'
import { useSearchState } from './search-state.ts'
import { useGlassTempo } from './use-glass-tempo.ts'
import { useGlass, type UseGlassOptions } from './use-glass.ts'

export type { GlassSearchItem, GlassSearchLayer } from './search-hooks.ts'

export type GlassSearchProps = Omit<
  ComponentPropsWithoutRef<'div'>,
  'children' | 'defaultValue' | 'onChange' | 'role'
> & {
  ref?: Ref<HTMLDivElement> | undefined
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
  /** The text typed (controlled), or its first value (uncontrolled). */
  query?: string | undefined
  defaultQuery?: string | undefined
  onQueryChange?: ((query: string) => void) | undefined
  /** The layer the field looks in alone (its `value`; `null`: every layer), controlled; or its first (uncontrolled). */
  layer?: string | null | undefined
  defaultLayer?: string | null | undefined
  onLayerChange?: ((layer: string | null) => void) | undefined
  /** How long the empty field waits, under focus or the pointer, before its layers bud off, in ms. Default 2000. */
  layersAfter?: number | undefined
  /** Play the field's arrival when it mounts: it comes in a little large, out of a blur. Default false. */
  arrive?: boolean | undefined
  /** Shown when nothing matches. */
  empty?: ReactNode
  /** What a screen reader is told of the results, given how many there are (0 too). Default: `No results`, `1 result`, `2 results`. */
  status?: ((results: number) => string) | undefined
  /** The most results listed at once. Default 50. */
  limit?: number | undefined
  /** Glass look. Default `clear`; `tinted` is the field's own background colour. */
  material?: GlassMaterial | undefined
  /** Clear glass: how much tint covers the backdrop (0 to 1, default 0.74). */
  tint?: number | undefined
  /** Clear glass: how much the backdrop is frosted, in px like CSS `blur()` (default 3.5). */
  blur?: number | undefined
  /** Fine-tuning of the glass, merged over the field's own. */
  optics?: GlassOptics | undefined
  /** `quick`: the field grows into its results in 250 ms and shuts in 200, not in about 640 ms and 1.6 s. */
  tempo?: 'default' | 'quick' | undefined
  /** The image or canvas under the field, or a ref to it: the glass draws itself from it (the webgl2 tier). */
  backdrop?: UseGlassOptions['backdrop']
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
 * The field's width is yours (`className` or `style`: it is 20 rem, at most the room it has, until you say
 * otherwise). Where the glass cannot draw it, `glass.css` gives it a frosted look with round buttons.
 */
export function GlassSearch(props: GlassSearchProps): ReactElement {
  const {
    layers,
    label,
    placeholder,
    name,
    disabled = false,
    onAction,
    layersAfter = 2000,
    arrive = false,
    empty = 'No results',
    status = searchStatus,
    limit = 50,
    material,
    tint = 0.74,
    blur = 3.5,
    optics,
    tempo,
    backdrop,
    tier,
    query,
    defaultQuery = '',
    onQueryChange,
    layer,
    defaultLayer = null,
    onLayerChange,
    ref,
    onFocus,
    onBlur,
    onPointerEnter,
    onPointerLeave,
    ...rest
  } = props
  const id = useId()
  const s = useSearchState({
    layers,
    limit,
    onAction,
    query,
    defaultQuery,
    onQueryChange,
    layer,
    defaultLayer,
    onLayerChange,
  })
  const quick = useGlassTempo(tempo) === 'quick'
  const m = useSearchMotion(layers, {
    active: s.active,
    open: s.open,
    disabled,
    layersAfter,
    quick,
    live: { rows: s.rows, chips: s.chips, root: s.chosen === null },
  })
  const glass = useMemo<GlassOptics>(
    () => ({ ...SEARCH_OPTICS, ...optics, dark: { ...SEARCH_OPTICS.dark, ...optics?.dark } }),
    [optics],
  )
  useGlass(m.host, { kind: 'field', material, tint, blur, optics: glass, backdrop, tier, restHeight: SEARCH_HEIGHT })
  // A press on the field's own glass (not on a button or a result) goes to the text.
  const onPointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    if (disabled || (e.target instanceof Element && e.target.closest('button, input, [role="option"]') !== null)) return
    e.preventDefault()
    s.input.current?.focus()
  }
  const listId = `${id}-list`
  const optionId = (key: string): string => `${id}-${key}`
  const height: Record<`--${string}`, string> = { '--glass-search-height': String(m.goal) }
  return (
    <div
      role="search"
      {...rest}
      ref={ref}
      data-glass-search=""
      data-glass-arrive={arrive ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      data-open={s.open || m.leaving ? '' : undefined}
      onFocus={(e) => {
        m.attention.onFocus()
        onFocus?.(e)
      }}
      onBlur={(e) => {
        m.attention.onBlur(e)
        onBlur?.(e)
      }}
      onPointerEnter={(e) => {
        m.attention.onPointerEnter(e)
        onPointerEnter?.(e)
      }}
      onPointerLeave={(e) => {
        m.attention.onPointerLeave()
        onPointerLeave?.(e)
      }}
    >
      <div
        ref={m.host}
        data-glass=""
        data-glass-field=""
        data-glass-material={material === 'tinted' ? 'tinted' : undefined}
        data-glass-apart={m.apart ? '' : undefined}
        data-glass-tempo={quick ? 'quick' : undefined}
        data-state={s.open ? 'open' : 'closed'}
        style={height}
        onPointerDown={onPointerDown}
      >
        <div data-glass-clip="">
          <FieldRow
            s={s}
            m={m}
            label={label}
            listId={listId}
            optionId={optionId}
            name={name}
            disabled={disabled}
            placeholder={placeholder}
          />
          <Results s={s} m={m} label={label} listId={listId} optionId={optionId} empty={empty} />
        </div>
        {m.droplets.map((l, i) => (
          <Droplet
            key={l.value}
            layer={l}
            from={m.droplets.length - 1 - i}
            apart={m.apart}
            disabled={disabled}
            onPick={() => {
              s.pick(l.value)
            }}
          />
        ))}
      </div>
      <div role="status" aria-live="polite" data-glass-sr="">
        {s.open && !s.loading ? status(s.rows.length) : ''}
      </div>
    </div>
  )
}
