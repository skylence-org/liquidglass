import {
  createAccordion,
  type AccordionEntry,
  type AccordionTempo,
  type AccordionVariant,
} from '@skylence-ai/liquidglass'
import { computed, defineComponent, h, onMounted, provide, shallowRef, watch } from 'vue'

import { ROOT } from './accordion-context.ts'
import { useMade } from './made.ts'
import { cardProps, carries, optional, sourceBackdrop, withDefault, type PropsOf } from './props.ts'
import { useGlassTempo } from './use-glass-tempo.ts'
import { sourceOf } from './use-glass.ts'

/** The same tint and frost in CSS, until the glass draws (and where it cannot). */
function lookOf(tint: number | undefined, blur: number | undefined): Record<`--${string}`, string> {
  const look: Record<`--${string}`, string> = {}
  if (tint !== undefined) look['--glass-accordion-tint'] = `${Math.min(1, Math.max(0, tint)) * 100}%`
  if (blur !== undefined) look['--glass-accordion-blur'] = `${Math.max(0, blur)}px`
  return look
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
 * `valueChange`, or `v-model:value`) or not (`defaultValue`). Each item wears card glass, drawn over a
 * `backdrop` on the webgl2 tier and by `glass.css` (`data-glass-accordion`) everywhere else. The height
 * motion follows `prefers-reduced-motion`.
 */
export const GlassAccordion = defineComponent({
  name: 'GlassAccordion',
  props: {
    /** `pills` (the default): pills that each open into a card. `tiles`: a block of tiles that part to let one open. */
    variant: withDefault<AccordionVariant>(String, 'pills'),
    /** More than one item open at a time. Default false. */
    multiple: optional<boolean>(Boolean),
    /** The open item can be closed (by pressing it, and Escape on pills). `false` keeps one open. Default true. */
    collapsible: optional<boolean>(Boolean),
    /** The `value`s of the open items, for an accordion its owner keeps (`v-model:value`, or with `valueChange`). */
    value: optional<string[]>(Array),
    /** The items open to begin with, for an accordion of its own. */
    defaultValue: optional<string[]>(Array),
    /** Tiles: whether the height goes a little past its size before it settles. Default true. */
    bounce: optional<boolean>(Boolean),
    /** `quick`: a pill grows in 300 ms and shrinks in 250, tiles part and close in 250. Default: the page's tempo. */
    tempo: optional<AccordionTempo>(String),
    /** The glass: how much tint covers what is behind (0 to 1). Default 0.6. */
    tint: cardProps.tint,
    /** The glass: how much it frosts what is behind, in px like CSS `blur()`. Default 10.25. */
    blur: cardProps.blur,
    /** Fine-tuning of the glass, merged over the accordion's own. */
    optics: cardProps.optics,
    /** The picture under the items, for the webgl2 tier (a canvas or image, or a ref to it). */
    backdrop: sourceBackdrop,
    /** Redraw the backdrop on every frame. */
    live: cardProps.live,
    /** The highest tier to use. */
    tier: cardProps.tier,
  },
  // The items that should be open, when a press, a key or a step asks for a change.
  emits: { 'update:value': carries<string[]>(), valueChange: carries<string[]>() },
  setup(props, { emit, slots }) {
    const root = shallowRef<HTMLDivElement | null>(null)
    const entries = shallowRef<AccordionEntry[]>([])
    const own = shallowRef<string[]>(props.defaultValue ?? [])
    const value = computed(() => props.value ?? own.value)
    const tempo = useGlassTempo(() => props.tempo)
    // The accordion is controlled from here, always: it asks, and the state answers.
    const made = useMade(
      root,
      () => ({
        variant: props.variant,
        multiple: props.multiple,
        collapsible: props.collapsible,
        bounce: props.bounce,
        tempo: props.tempo,
        tint: props.tint,
        blur: props.blur,
        optics: props.optics,
        backdrop: sourceOf(props.backdrop),
        live: props.live,
        tier: props.tier,
      }),
      (node, options) =>
        createAccordion(node, {
          ...options,
          value: value.value,
          onValueChange: (next) => {
            if (props.value === undefined) own.value = next
            emit('update:value', next)
            emit('valueChange', next)
          },
          onItemsChange: (now) => {
            entries.value = now
          },
        }),
    )
    // What is open is the state's: a change of what it says moves the cards, another array that says the same does not.
    const answer = (): void => {
      made.value?.setValue(value.value)
    }
    onMounted(answer)
    watch(() => value.value.join('\u0000'), answer, { flush: 'post' })
    provide(ROOT, {
      variant: computed(() => props.variant),
      value,
      entries,
      step: (offset) => {
        made.value?.step(offset)
      },
      close: () => {
        made.value?.closeAll()
      },
    })
    return () => {
      const look = lookOf(props.tint, props.blur)
      return h(
        'div',
        {
          'data-glass-accordion': '',
          'data-glass-variant': props.variant,
          'data-glass-tempo': tempo.value === 'quick' ? 'quick' : undefined,
          ...(Object.keys(look).length === 0 ? {} : { style: look }),
          ref: root,
        },
        slots['default']?.(),
      )
    }
  },
})

export type GlassAccordionProps = PropsOf<typeof GlassAccordion>
