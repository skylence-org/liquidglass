import {
  badgeAttributes,
  badgeText,
  createBadge,
  variantOf,
  type GlassBadge as CoreBadge,
  type GlassBadgeOptions,
} from '@skylence-ai/liquidglass'
import { defineComponent, h, mergeProps, onBeforeUnmount, onMounted, onUpdated, shallowRef, type ShallowRef } from 'vue'

import { optional, type PropsOf } from './props.ts'
import { textOf } from './text.ts'

/** Makes the badge for the element: again for another tier, and told every other option as it changes. `options` is what the last render was of. */
function useBadge(element: Readonly<ShallowRef<HTMLSpanElement | null>>, options: () => GlassBadgeOptions): void {
  let made: CoreBadge | null = null
  let said = ''
  let tier: GlassBadgeOptions['tier']
  const make = (): void => {
    made?.destroy()
    const now = options()
    said = JSON.stringify(now)
    tier = now.tier
    made = element.value === null ? null : createBadge(element.value, now)
  }
  onMounted(make)
  onUpdated(() => {
    const now = options()
    if (now.tier !== tier) make()
    else if (JSON.stringify(now) !== said) {
      said = JSON.stringify(now)
      made?.update(now)
    }
  })
  onBeforeUnmount(() => {
    made?.destroy()
    made = null
  })
}

/**
 * A badge made of glass, after Liquid Glass UI's GlassBadge: a `label` (the prop, or the text of
 * the default slot) that flows through it, a `count` (over `max`: "99+"; `hideZero` hides it at 0)
 * or a `dot`. Its text is always in the page as text for assistive technology (`aria-label` names
 * it, `announce` makes it a live region). The glass draws it once it can (WebGL2); before that, and
 * where it cannot, `glass.css` (`data-glass-badge`) does, with the label flowing as a CSS marquee.
 * Attributes, classes, styles and listeners go to the `<span>`.
 */
export const GlassBadge = defineComponent({
  name: 'GlassBadge',
  inheritAttrs: false,
  props: {
    /** What the badge shows. Default: a `count` where there is one, else a `label` where there is one, else a `dot`. */
    variant: optional<GlassBadgeOptions['variant']>(String),
    /** The text that flows through a `label` badge. */
    label: optional<string>(String),
    /** The number a `count` badge shows. */
    count: optional<number>(Number),
    /** The most a `count` badge shows: over it, "99+". Default 99. */
    max: optional<number>(Number),
    /** A `count` of 0 hides the badge. Default false. */
    hideZero: optional<boolean>(Boolean),
    /** Loops per second at rest. Default 0.4. */
    speed: optional<number>(Number),
    /** How much of the badge's colour covers its picture, 0 to 1. Default 0.82. */
    tint: optional<number>(Number),
    /** The separator's colour (a CSS colour). Default: the text's. */
    dotColor: optional<string>(String),
    /** The badge's accessible name where its text is not enough ("3 unread messages"). */
    ariaLabel: optional<string>(String),
    /** Makes the badge a live region (role="status"): a count that changes is announced. */
    announce: optional<boolean>(Boolean),
    /** The highest tier to use. Default webgl2. */
    tier: optional<GlassBadgeOptions['tier']>(String),
    /** The badge's colour: a hex, rgb() or named colour, or a CSS variable. Default #3291ff. */
    color: optional<string>(String),
  },
  setup(props, { attrs, slots }) {
    const element = shallowRef<HTMLSpanElement | null>(null)
    let shown: GlassBadgeOptions = {}
    useBadge(element, () => shown)
    return () => {
      const { color, ...options } = props
      const content = slots['default']?.()
      shown = { ...options, label: props.label ?? (content === undefined ? undefined : textOf(content).trim()) }
      // What the badge has before the glass does (the server's, and the first paint).
      const marks = new Map(badgeAttributes(shown))
      return h(
        'span',
        // After the attributes given: the badge's own marks win, and its colour comes after a style, as React's does.
        mergeProps(attrs, {
          role: marks.get('role') ?? undefined,
          'aria-label': marks.get('aria-label') ?? undefined,
          'aria-hidden': marks.get('aria-hidden') ?? undefined,
          hidden: marks.get('hidden') === '' ? true : undefined,
          'data-glass-badge': '',
          'data-glass-badge-variant': variantOf(shown),
          ...(color === undefined ? {} : { style: { '--glass-badge-color': color } }),
          ref: element,
        }),
        [h('span', { 'data-glass-badge-text': '' }, badgeText(shown))],
      )
    }
  },
})

export type GlassBadgeProps = PropsOf<typeof GlassBadge>
