<script lang="ts">
  import { badgeAttributes, badgeText, createBadge, variantOf, type GlassBadge as Badge } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import { inlineStyle, withLook } from './glass.js'
  import { made, stable } from './made.svelte.js'
  import type { GlassBadgeProps } from './types.js'

  /**
   * A badge made of glass, after Liquid Glass UI's GlassBadge: a `label` that flows through it, a
   * `count` (over `max`: "99+"; `hideZero` hides it at 0) or a `dot`. Its text is always in the page as
   * text for assistive technology (`aria-label` names it, `announce` makes it a live region). The glass
   * draws it once it can (WebGL2); before that, and where it cannot, `glass.css` (`data-glass-badge`)
   * does, with the label flowing as a CSS marquee. Everything else goes to the `<span>`.
   */
  let {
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
    style,
    ref = $bindable(null),
    'aria-label': ariaLabel,
    ...rest
  }: GlassBadgeProps = $props()

  const options = $derived({
    variant,
    label,
    count,
    max,
    hideZero,
    speed,
    tint,
    dotColor,
    ariaLabel,
    announce,
    tier,
  })
  // What the badge has before the glass does (the server's, and the first paint).
  const marks = $derived(new Map(badgeAttributes(options)))

  // Another badge for another tier; every other option is told to the one there is.
  const highest = stable(() => ({ tier }))
  let badge: Badge | null = null
  $effect(() => {
    const now = options
    badge?.update(now)
  })
  const look = $derived(withLook(style, { '--glass-badge-color': color }))
  // The first style is the attribute, so the server renders it; later ones go through `inlineStyle`.
  const firstLook = untrack(() => look)
</script>

<span
  style={firstLook}
  {...rest}
  role={marks.get('role') ?? undefined}
  aria-label={marks.get('aria-label') ?? undefined}
  aria-hidden={marks.get('aria-hidden') === 'true' ? 'true' : undefined}
  hidden={marks.get('hidden') === '' ? true : undefined}
  data-glass-badge=""
  data-glass-badge-variant={variantOf(options)}
  bind:this={ref}
  {@attach made(
    highest(),
    (node) => createBadge(node, options),
    (made) => {
      badge = made
    },
  )}
  {@attach inlineStyle(look)}><span data-glass-badge-text="">{badgeText(options)}</span></span
>
