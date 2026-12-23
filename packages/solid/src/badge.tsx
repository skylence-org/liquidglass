import { badgeAttributes, badgeText, createBadge, variantOf, type GlassBadgeOptions } from '@skylence-ai/liquidglass'
import { children, createEffect, createMemo, splitProps, type ComponentProps, type JSX } from 'solid-js'

import { give, outside, outsideKeys, textOf } from './field.ts'
import { same, useMade } from './made.ts'

export type GlassBadgeProps = Omit<ComponentProps<'span'>, 'color' | 'children' | 'aria-label'> & {
  /** The label that flows through the badge, as text (what `label` is, where it is not given). */
  children?: string | number | (string | number)[] | undefined
  /** The badge's colour: a hex, rgb() or named colour, or a CSS variable. Default #3291ff. */
  color?: string | undefined
  /** The badge's accessible name where its text is not enough ("3 unread messages"). */
  'aria-label'?: string | undefined
} & Omit<GlassBadgeOptions, 'ariaLabel'>

/**
 * A badge made of glass, after Liquid Glass UI's GlassBadge: a `label` that flows through it, a
 * `count` (over `max`: "99+"; `hideZero` hides it at 0) or a `dot`. Its text is always in the page
 * as text for assistive technology (`aria-label` names it, `announce` makes it a live region). The
 * glass draws it once it can (WebGL2); before that, and where it cannot, `glass.css`
 * (`data-glass-badge`) does, with the label flowing as a CSS marquee. Props other than those below go
 * to the `<span>`.
 */
export function GlassBadge(props: GlassBadgeProps): JSX.Element {
  const [given, look, local, rest] = splitProps(
    props,
    ['variant', 'count', 'max', 'hideZero', 'speed', 'tint', 'dotColor', 'announce', 'tier'],
    outsideKeys,
    ['label', 'children', 'aria-label', 'color', 'ref'],
  )
  let badge: HTMLSpanElement | undefined
  // The glass draws the label as a picture of its text, so a text in parts is put together.
  const content = children(() => local.children)
  const label = (): string | undefined => local.label ?? (content() === undefined ? undefined : textOf(content()))
  const options = createMemo(
    (): GlassBadgeOptions => ({
      // Each by name: an option that is taken away has to be told, and a store's props do not even list it.
      variant: given.variant,
      count: given.count,
      max: given.max,
      hideZero: given.hideZero,
      speed: given.speed,
      tint: given.tint,
      dotColor: given.dotColor,
      announce: given.announce,
      tier: given.tier,
      label: label(),
      ariaLabel: local['aria-label'],
    }),
    undefined,
    { equals: same },
  )
  // Made again for another tier, and told every other option as it changes.
  const made = useMade(
    () => badge,
    () => ({ tier: given.tier }),
    (node) => createBadge(node, options()),
  )
  createEffect(() => {
    made()?.update(options())
  })
  // What the badge has before the glass does (the server's, and the first paint).
  const marks = createMemo(() => new Map(badgeAttributes(options())))
  const named = (): { role?: 'status' | 'img' } => {
    const role = marks().get('role')
    return role === 'status' || role === 'img' ? { role } : {}
  }
  return (
    <span
      {...rest}
      {...named()}
      aria-label={marks().get('aria-label') ?? undefined}
      aria-hidden={marks().get('aria-hidden') === 'true' ? 'true' : undefined}
      hidden={marks().get('hidden') === '' ? true : undefined}
      data-glass-badge=""
      data-glass-badge-variant={variantOf(options())}
      {...outside(look, { '--glass-badge-color': local.color })}
      ref={(node) => {
        badge = node
        give(local.ref, node)
      }}
    >
      <span data-glass-badge-text="">{badgeText(options())}</span>
    </span>
  )
}
