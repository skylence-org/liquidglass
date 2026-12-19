import type { AccordionTempo, AccordionVariant, BackdropSource, GlassOptics } from '@skylence-ai/liquidglass'
import { useRef, useState, type ComponentPropsWithoutRef, type ReactElement, type Ref } from 'react'

import { RootContext, type Root } from './accordion-context.ts'
import { useAccordion } from './use-accordion.ts'
import { useRefs, type UseGlassOptions } from './use-glass.ts'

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
  /** The picture under the items, for the webgl2 tier (a canvas or image, not a ref). */
  backdrop?: BackdropSource | undefined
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
 * `onValueChange`) or not (`defaultValue`). Each item wears card glass (`createGlass`, `kind: 'card'`),
 * drawn over a `backdrop` on the webgl2 tier and by `glass.css` (`data-glass-accordion`) everywhere else.
 * The height motion follows `prefers-reduced-motion`.
 */
export function GlassAccordion({
  variant = 'pills',
  multiple,
  collapsible,
  value: controlled,
  defaultValue,
  onValueChange,
  bounce,
  tempo,
  tint,
  blur,
  optics,
  backdrop,
  live,
  tier,
  ref,
  children,
  ...props
}: GlassAccordionProps): ReactElement {
  const root = useRef<HTMLDivElement | null>(null)
  const [own, setOwn] = useState<string[]>(defaultValue ?? [])
  const value = controlled ?? own
  const { made, entries } = useAccordion(
    root,
    { variant, multiple, collapsible, bounce, tempo, tint, blur, optics, backdrop, live, tier },
    value,
    (next) => {
      if (controlled === undefined) setOwn(next)
      onValueChange?.(next)
    },
  )
  const context: Root = {
    variant,
    value,
    entries,
    step: (offset) => void made.current?.step(offset),
    close: () => void made.current?.closeAll(),
  }
  return (
    <RootContext.Provider value={context}>
      <div data-glass-accordion="" data-glass-variant={variant} {...props} ref={useRefs(root, ref)}>
        {children}
      </div>
    </RootContext.Provider>
  )
}
