import {
  badgeAttributes,
  badgeText,
  createBadge,
  variantOf,
  type GlassBadge as CoreBadge,
  type GlassBadgeOptions,
} from '@skylence-ai/liquidglass'
import {
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactElement,
  type Ref,
  type RefObject,
} from 'react'

import { useRefs } from './use-glass.ts'

export type GlassBadgeProps = Omit<ComponentPropsWithoutRef<'span'>, 'color' | 'children'> & {
  /** The badge's ref. */
  ref?: Ref<HTMLSpanElement> | undefined
  /** The label that flows through the badge (what `label` is, where it is not given). */
  children?: string | undefined
  /** The badge's colour: a hex, rgb() or named colour, or a CSS variable. Default #3291ff. */
  color?: string | undefined
  /** The badge's class. */
  className?: string | undefined
  /** The badge's style. */
  style?: CSSProperties | undefined
} & Omit<GlassBadgeOptions, 'ariaLabel'>

/** Makes the badge for the element: again for another tier, and told every other option as it changes. */
function useBadge(node: RefObject<HTMLSpanElement | null>, options: GlassBadgeOptions): void {
  const made = useRef<CoreBadge | null>(null)
  useEffect(() => {
    made.current = node.current === null ? null : createBadge(node.current, options)
    return () => {
      made.current?.destroy()
      made.current = null
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [node, options.tier])
  const key = JSON.stringify(options)
  useEffect(() => {
    made.current?.update(options)
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

/**
 * A badge made of glass, after Liquid Glass UI's GlassBadge: a `label` that flows through it, a
 * `count` (over `max`: "99+"; `hideZero` hides it at 0) or a `dot`. Its text is always in the page
 * as text for assistive technology (`aria-label` names it, `announce` makes it a live region). The
 * glass draws it once it can (WebGL2); before that, and where it cannot, `glass.css`
 * (`data-glass-badge`) does, with the label flowing as a CSS marquee. Props other than those below go
 * to the `<span>`.
 */
export function GlassBadge({
  variant,
  label,
  count,
  max,
  hideZero,
  speed,
  tint,
  dotColor,
  announce,
  tier,
  color,
  children,
  className,
  style,
  ref,
  'aria-label': ariaLabel,
  ...props
}: GlassBadgeProps): ReactElement {
  const node = useRef<HTMLSpanElement | null>(null)
  const options: GlassBadgeOptions = {
    variant,
    label: label ?? children,
    count,
    max,
    hideZero,
    speed,
    tint,
    dotColor,
    ariaLabel,
    announce,
    tier,
  }
  useBadge(node, options)
  return (
    <Span {...props} options={options} color={color} className={className} style={style} ref={useRefs(node, ref)} />
  )
}

type SpanProps = ComponentPropsWithoutRef<'span'> & {
  options: GlassBadgeOptions
  color: string | undefined
  ref: Ref<HTMLSpanElement>
}

/** The element: what the badge has before the glass does (the server's, and the first paint), its text for assistive technology. */
function Span({ options, color, style, ref, ...props }: SpanProps): ReactElement {
  const given = new Map(badgeAttributes(options))
  const attributes = {
    role: given.get('role') ?? undefined,
    'aria-label': given.get('aria-label') ?? undefined,
    'aria-hidden': given.get('aria-hidden') === 'true' ? true : undefined,
    hidden: given.get('hidden') === '' ? true : undefined,
  }
  const look = color === undefined ? style : { ...style, '--glass-badge-color': color }
  return (
    <span
      {...props}
      {...attributes}
      data-glass-badge=""
      data-glass-badge-variant={variantOf(options)}
      style={look}
      ref={ref}
    >
      <span data-glass-badge-text="">{badgeText(options)}</span>
    </span>
  )
}
