import type { AccordionTempo, AccordionVariant, GlassOptics } from '@skylence-ai/liquidglass'
import { useRef, useState, type ComponentPropsWithoutRef, type ReactElement, type Ref } from 'react'

import { RootContext, type Root } from './accordion-context.ts'
import { useAccordion, type Setup } from './use-accordion.ts'
import { useGlassTempo } from './use-glass-tempo.ts'
import { useRefs, type SourceBackdrop, type UseGlassOptions } from './use-glass.ts'

/** The same tint and frost in CSS, until the glass draws (and where it cannot). */
function lookOf(tint: number | undefined, blur: number | undefined): Record<`--${string}`, string> {
  const look: Record<`--${string}`, string> = {}
  if (tint !== undefined) look['--glass-accordion-tint'] = `${Math.min(1, Math.max(0, tint)) * 100}%`
  if (blur !== undefined) look['--glass-accordion-blur'] = `${Math.max(0, blur)}px`
  return look
}

export type GlassAccordionProps = Omit<ComponentPropsWithoutRef<'div'>, 'defaultValue'> & {
  ref?: Ref<HTMLDivElement> | undefined
  /** `pills` (the default): pills that each open into a card. `tiles`: a block of tiles that part to let one open. */
  variant?: AccordionVariant | undefined
  /** More than one item open at a time. Default false. */
  multiple?: boolean | undefined
  /** The open item can be closed (by pressing it, and Escape on pills). `false` keeps one open. Default true. */
  collapsible?: boolean | undefined
  /** The `value`s of the open items, to control the accordion with `onValueChange`. */
  value?: string[] | undefined
  /** The items open to begin with, when not controlled. */
  defaultValue?: string[] | undefined
  /** Called with the items that should be open when a press, a key or a step asks for a change. */
  onValueChange?: ((value: string[]) => void) | undefined
  /** Tiles: whether the height goes a little past its size before it settles. Default true. */
  bounce?: boolean | undefined
  /** `quick`: a pill grows in 300 ms and shrinks in 250, tiles part and close in 250. Default `default`. */
  tempo?: AccordionTempo | undefined
  /** The glass: how much tint covers what is behind (0 to 1). Default 0.6. */
  tint?: number | undefined
  /** The glass: how much it frosts what is behind, in px like CSS `blur()`. Default 10.25. */
  blur?: number | undefined
  /** Fine-tuning of the glass, merged over the accordion's own. */
  optics?: GlassOptics | undefined
  /**
   * The picture under the items, or a ref to it, for the webgl2 tier. A ref is read as the accordion mounts,
   * when it holds only what stands before the accordion in the page.
   */
  backdrop?: SourceBackdrop
  /** Redraw the backdrop on every frame. */
  live?: boolean | undefined
  /** The highest tier to use. */
  tier?: UseGlassOptions['tier']
}

/** The setup of the accordion out of the props, and what is left of them. */
function split({
  variant = 'pills',
  multiple,
  collapsible,
  bounce,
  tempo,
  tint,
  blur,
  optics,
  backdrop,
  live,
  tier,
  ...rest
}: GlassAccordionProps): [Setup & { variant: AccordionVariant }, GlassAccordionProps] {
  return [{ variant, multiple, collapsible, bounce, tempo, tint, blur, optics, backdrop, live, tier }, rest]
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
 * `onValueChange`) or not (`defaultValue`). Each item wears card glass (`createGlass`, `kind: 'card'`),
 * drawn over a `backdrop` on the webgl2 tier and by `glass.css` (`data-glass-accordion`) everywhere else.
 * The height motion follows `prefers-reduced-motion`.
 */
export function GlassAccordion(props: GlassAccordionProps): ReactElement {
  const [setup, { value: controlled, defaultValue, onValueChange, style, ref, children, ...rest }] = split(props)
  const root = useRef<HTMLDivElement | null>(null)
  const quick = useGlassTempo(setup.tempo) === 'quick'
  const [own, setOwn] = useState<string[]>(defaultValue ?? [])
  const value = controlled ?? own
  const { made, entries } = useAccordion(root, setup, value, (next) => {
    if (controlled === undefined) setOwn(next)
    onValueChange?.(next)
  })
  const context: Root = {
    variant: setup.variant,
    value,
    entries,
    step: (offset) => void made.current?.step(offset),
    close: () => void made.current?.closeAll(),
  }
  return (
    <RootContext.Provider value={context}>
      <div
        data-glass-accordion=""
        data-glass-variant={setup.variant}
        data-glass-tempo={quick ? 'quick' : undefined}
        style={{ ...lookOf(setup.tint, setup.blur), ...style }}
        {...rest}
        ref={useRefs(root, ref)}
      >
        {children}
      </div>
    </RootContext.Provider>
  )
}
