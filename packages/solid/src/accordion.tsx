import {
  createAccordion,
  type AccordionEntry,
  type AccordionTempo,
  type AccordionVariant,
} from '@skylence-ai/liquidglass'
import {
  createEffect,
  createMemo,
  createSignal,
  mergeProps,
  splitProps,
  untrack,
  type ComponentProps,
  type JSX,
} from 'solid-js'

import { RootContext } from './accordion-context.ts'
import { give, under } from './field.ts'
import { same, useMade } from './made.ts'
import { useGlassTempo } from './use-glass-tempo.ts'
import { sourceOf, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

/** The same tint and frost in CSS, until the glass draws (and where it cannot). */
const lookOf = (tint: number | undefined, blur: number | undefined): Record<`--${string}`, string | undefined> => ({
  '--glass-accordion-tint': tint === undefined ? undefined : `${Math.min(1, Math.max(0, tint)) * 100}%`,
  '--glass-accordion-blur': blur === undefined ? undefined : `${Math.max(0, blur)}px`,
})

export type GlassAccordionProps = ComponentProps<'div'> & {
  /** `pills` (the default): pills that each open into a card. `tiles`: a block of tiles that part to let one open. */
  variant?: AccordionVariant | undefined
  /** More than one item open at a time. Default false. */
  multiple?: boolean | undefined
  /** The open item can be closed (by pressing it, and Escape on pills). `false` keeps one open. Default true. */
  collapsible?: boolean | undefined
  /** The `value`s of the open items, for an accordion its owner keeps (with `onValueChange`). */
  value?: string[] | undefined
  /** The items open to begin with, for an accordion of its own. */
  defaultValue?: string[] | undefined
  /** Called with the items that should be open when a press, a key or a step asks for a change. */
  onValueChange?: ((value: string[]) => void) | undefined
  /** Tiles: whether the height goes a little past its size before it settles. Default true. */
  bounce?: boolean | undefined
  /** `quick`: a pill grows in 300 ms and shrinks in 250, tiles part and close in 250. Default: the page's tempo. */
  tempo?: AccordionTempo | undefined
  /** The glass: how much tint covers what is behind (0 to 1). Default 0.6. */
  tint?: number | undefined
  /** The glass: how much it frosts what is behind, in px like CSS `blur()`. Default 10.25. */
  blur?: number | undefined
  /** Fine-tuning of the glass, merged over the accordion's own. */
  optics?: UseGlassOptions['optics']
  /** The picture under the items, for the webgl2 tier: a canvas or image, or a function that returns it. */
  backdrop?: SourceBackdrop
  /** Redraw the backdrop on every frame. */
  live?: boolean | undefined
  /** The highest tier to use. */
  tier?: UseGlassOptions['tier']
}

/**
 * An accordion of glass, after Liquid Glass UI's GlassAccordion. `variant="pills"` (the default) is a
 * list of glass pills that each grow into a card holding their content, in width and height together,
 * while the others make room; up, down and close buttons step from card to card. `variant="tiles"`
 * is a block of glass tiles that lie against each other and part to let one open.
 *
 *   <GlassAccordion>
 *     <GlassAccordionList>
 *       <GlassAccordionItem value="salah">
 *         <GlassAccordionTrigger>Salah</GlassAccordionTrigger>
 *         <GlassAccordionContent>Five prayers a day.</GlassAccordionContent>
 *       </GlassAccordionItem>
 *     </GlassAccordionList>
 *   </GlassAccordion>
 *
 * The behaviour is the WAI-ARIA accordion's on native elements: each trigger is a `<button>` in a
 * heading, so Enter, Space and `disabled` are the browser's, and the arrow keys, Home and End move
 * between triggers. One item is open at a time unless `multiple`. Use it controlled (`value` with
 * `onValueChange`) or not (`defaultValue`). Each item wears card glass, drawn over a `backdrop` on the
 * webgl2 tier and by `glass.css` (`data-glass-accordion`) everywhere else. The height motion follows
 * `prefers-reduced-motion`.
 */
export function GlassAccordion(props: GlassAccordionProps): JSX.Element {
  const [setup, local, rest] = splitProps(
    mergeProps({ variant: 'pills' } as const, props),
    ['variant', 'multiple', 'collapsible', 'bounce', 'tempo', 'tint', 'blur', 'optics', 'live', 'tier'],
    ['value', 'defaultValue', 'onValueChange', 'backdrop', 'style', 'ref', 'children'],
  )
  let root: HTMLDivElement | undefined
  const [entries, setEntries] = createSignal<AccordionEntry[]>([])
  const [own, setOwn] = createSignal(untrack(() => local.defaultValue ?? []))
  // Another array that says the same moves nothing.
  const value = createMemo(() => local.value ?? own(), undefined, { equals: same })
  const tempo = useGlassTempo(() => setup.tempo)
  // The accordion is controlled from here, always: it asks, and the state answers.
  const made = useMade(
    () => root,
    () => ({ ...setup, backdrop: sourceOf(local.backdrop) }),
    (node, options) =>
      createAccordion(node, {
        ...options,
        value: value(),
        onValueChange: (next) => {
          if (local.value === undefined) setOwn(next)
          local.onValueChange?.(next)
        },
        onItemsChange: (now) => {
          setEntries(now)
        },
      }),
  )
  createEffect(() => {
    made()?.setValue(value())
  })
  return (
    <RootContext.Provider
      value={{
        variant: () => setup.variant,
        value,
        entries,
        step: (offset) => {
          made()?.step(offset)
        },
        close: () => {
          made()?.closeAll()
        },
      }}
    >
      <div
        data-glass-accordion=""
        data-glass-variant={setup.variant}
        data-glass-tempo={tempo() === 'quick' ? 'quick' : undefined}
        {...under(lookOf(setup.tint, setup.blur), local.style)}
        {...rest}
        ref={(node) => {
          root = node
          give(local.ref, node)
        }}
      >
        {local.children}
      </div>
    </RootContext.Provider>
  )
}
