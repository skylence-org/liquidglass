import { createCounter } from '@skylence-ai/liquidglass'
import { computed, defineComponent, h, onMounted, onUpdated, shallowRef } from 'vue'

import { useMade } from './made.ts'
import { optional, type PropsOf } from './props.ts'

/**
 * A number whose digits roll to their new value, each on a drum of 0 to 9, after Liquid Glass UI's
 * GlassCounter. Not glass: no renderer and no picture of the page, so it works the same with WebGL2
 * off. The number is written with Intl.NumberFormat (`locales`, `format`), is on the page before
 * any script has run, and is read out as one text; the drums are hidden from the accessibility
 * tree. Under reduced motion the new number is simply there. Attributes and listeners go to the
 * outer span.
 */
export const GlassCounter = defineComponent({
  name: 'GlassCounter',
  props: {
    /** The number shown; its digits roll to each new one. */
    value: { type: Number, required: true },
    /** The drum turns the way the value went (a slider). Without it, always onward (a counter). */
    follow: Boolean,
    /** The language the number is written in, as Intl.NumberFormat takes it. Default: the reader's, so pass it for the same text on the server and in the browser. */
    locales: optional<Intl.LocalesArgument>([String, Array, Object]),
    /** How the number is written, as Intl.NumberFormatOptions. */
    format: optional<Intl.NumberFormatOptions>(Object),
  },
  setup(props) {
    const reel = shallowRef<HTMLSpanElement | null>(null)
    const spoken = shallowRef<HTMLSpanElement | null>(null)
    const text = computed(() => new Intl.NumberFormat(props.locales, props.format).format(props.value))
    // The drums are made again when the language or the format says something else, not for another object that says the same.
    const drums = useMade(
      reel,
      () => ({ follow: props.follow, said: `${String(props.locales)}|${JSON.stringify(props.format)}` }),
      (node, { follow }) => {
        const { locales, format, value } = props
        // The drums start from this number, not from what a server wrote there in another language.
        node.textContent = text.value
        return createCounter(node, { follow, locales, format, value })
      },
    )
    onUpdated(() => {
      drums.value?.show(props.value)
    })
    // A server in another language wrote another text, which hydration leaves: the browser's own is said here.
    onMounted(() => {
      if (spoken.value !== null && spoken.value.textContent !== text.value) spoken.value.textContent = text.value
    })
    // The number as text, there before any script. The drums take its place, and Vue never writes there again (it would wipe
    // them). Both texts are `textContent`, which hydration does not compare.
    const first = text.value
    return () =>
      h('span', { 'data-glass-counter-field': '' }, [
        h('span', { 'data-glass-counter': '', 'aria-hidden': 'true', ref: reel, textContent: first }),
        h('span', { 'data-glass-counter-text': '', ref: spoken, textContent: text.value }),
      ])
  },
})

export type GlassCounterProps = PropsOf<typeof GlassCounter>
