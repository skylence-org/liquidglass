<script lang="ts">
  import { createAccordion, type AccordionEntry, type GlassAccordion as Accordion } from '@skylence-ai/liquidglass'
  import { untrack } from 'svelte'

  import { shareRoot } from './accordion.js'
  import type { GlassAccordionProps } from './composites.js'
  import { inlineStyle, withLook } from './glass.js'
  import { made, stable } from './made.svelte.js'
  import { tempo as tempoNow } from './tempo.svelte.js'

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
   * between triggers. One item is open at a time unless `multiple`. Use it bound (`bind:value`) or on
   * its own (`defaultValue`), with `onValueChange` to hear of a change. Each item wears card glass, drawn
   * over a `backdrop` on the webgl2 tier and by `glass.css` (`data-glass-accordion`) everywhere else. The
   * height motion follows `prefers-reduced-motion`.
   */
  let {
    variant = 'pills',
    multiple,
    collapsible,
    value = $bindable(),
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
    style,
    children,
    ref = $bindable(null),
    ...rest
  }: GlassAccordionProps = $props()

  const start = untrack(() => defaultValue ?? [])
  const opened = $derived([...(value ?? start)])
  // What is open, as one string: another array that says the same moves nothing.
  const key = $derived(opened.join('\u0000'))
  let entries = $state.raw<readonly AccordionEntry[]>([])
  let accordion: Accordion | null = null
  const options = stable(() => ({
    variant,
    multiple,
    collapsible,
    bounce,
    tempo,
    tint,
    blur,
    optics,
    backdrop: backdrop ?? undefined,
    live,
    tier,
  }))
  shareRoot({
    get variant() {
      return variant
    },
    get value() {
      return opened
    },
    get entries() {
      return entries
    },
    step(offset) {
      accordion?.step(offset)
    },
    close() {
      accordion?.closeAll()
    },
  })
  // The accordion asks and the state answers: a change of what is open moves the cards.
  $effect(() => {
    void key
    accordion?.setValue(untrack(() => opened))
  })

  // The same tint and frost in CSS, until the glass draws, then the style of yours.
  const look = $derived(
    [
      withLook(undefined, {
        '--glass-accordion-tint': tint === undefined ? undefined : `${Math.min(1, Math.max(0, tint)) * 100}%`,
        '--glass-accordion-blur': blur === undefined ? undefined : `${Math.max(0, blur)}px`,
      }),
      style,
    ]
      .filter((part) => part !== undefined && part !== null && part !== '')
      .join(';'),
  )
  // The first style is the attribute, so the server renders it; later ones go through `inlineStyle`.
  const firstStyle = untrack(() => (look === '' ? undefined : look))
</script>

<div
  data-glass-accordion=""
  data-glass-variant={variant}
  data-glass-tempo={tempoNow(tempo) === 'quick' ? 'quick' : undefined}
  style={firstStyle}
  {...rest}
  bind:this={ref}
  {@attach made(
    options(),
    (node, now) => {
      const made = createAccordion(node, {
        ...now,
        value: opened,
        onValueChange: (next) => {
          value = next
          onValueChange?.(next)
        },
        onItemsChange: (items) => {
          entries = items
        },
      })
      made.setValue(opened)
      return made
    },
    (made) => {
      accordion = made
    },
  )}
  {@attach inlineStyle(look)}
>
  {@render children?.()}
</div>
