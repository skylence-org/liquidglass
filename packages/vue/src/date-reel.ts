import { createDateReel, type GlassDateReelOptions } from '@skylence-ai/liquidglass'
import { defineComponent, h, nextTick, shallowRef, watch } from 'vue'

import { useMade } from './made.ts'
import { carries, optional, type PropsOf } from './props.ts'

/**
 * Date and time reels that turn through one band, after Liquid Glass UI's GlassDateReel. Not glass: a
 * flat band, no canvas, so it is the same with WebGL2 off. Every reel has a number input over it (a
 * spinbutton: arrow keys, Page Up and Down, Home and End, typing, the form, and the screen reader are
 * the browser's), the group takes `aria-label` or `aria-labelledby`. The reels are made in the
 * browser, after hydration, so the server's markup is the same whatever the date and language.
 * Attributes and listeners go to the outer div.
 */
export const GlassDateReel = defineComponent({
  name: 'GlassDateReel',
  props: {
    /** Which reels: date and time (default), the date alone, or the time alone. */
    mode: optional<GlassDateReelOptions['mode']>(String),
    /** The value as an ISO string ("2026-12-10T09:00", "2026-12-10" or "09:00"), for a picker its owner keeps (`v-model:value`, or with `valueChange`). */
    value: optional<string | null>([String, null]),
    /** The value it starts with, for one of its own. Left out, the reels start at now and there is no value until one is turned. */
    defaultValue: optional<string | null>([String, null]),
    /** The earliest value (ISO). Also where the year reel begins (default: 100 years back). */
    min: optional<string>(String),
    /** The latest value (ISO). Also where the year reel ends (default: 20 years ahead). */
    max: optional<string>(String),
    /** A 12 or 24 hour clock. Default: the locale's. */
    hourCycle: optional<GlassDateReelOptions['hourCycle']>(Number),
    /** The language of the month names, AM/PM and the order of the reels. Default: the page's. */
    locale: optional<string>(String),
    /** Minutes between two entries of the minute reel: 1 (default), 5, 10, 15 or 30. */
    minuteStep: optional<GlassDateReelOptions['minuteStep']>(Number),
    /** The reels turn in, one after another, the first time half of the picker is seen. Default true. */
    intro: optional<boolean>(Boolean),
    disabled: optional<boolean>(Boolean),
    readOnly: optional<boolean>(Boolean),
    /** Submits the ISO value under this name, through a hidden input. */
    name: optional<string>(String),
    /** The form that hidden input belongs to. */
    form: optional<string>(String),
  },
  // A reel has come to rest on a new entry, or the keyboard changed one.
  emits: { 'update:value': carries<string>(), valueChange: carries<string>() },
  setup(props, { emit }) {
    const host = shallowRef<HTMLDivElement | null>(null)
    // What the reels showed when they were taken down to be made again.
    let kept: string | null = null
    const made = useMade(
      host,
      () => ({
        mode: props.mode,
        min: props.min,
        max: props.max,
        hourCycle: props.hourCycle,
        locale: props.locale,
        minuteStep: props.minuteStep,
        intro: props.intro,
        disabled: props.disabled,
        readOnly: props.readOnly,
        name: props.name,
        form: props.form,
      }),
      (node, options) => {
        const reels = createDateReel(node, {
          ...options,
          value: props.value === undefined ? (kept ?? props.defaultValue) : props.value,
          onValueChange: (next) => {
            emit('update:value', next)
            emit('valueChange', next)
            void settle()
          },
        })
        return {
          turn: (value: string | null) => {
            if (reels.value !== value) reels.setValue(value)
          },
          destroy: () => {
            kept = reels.value
            reels.destroy()
          },
        }
      },
    )
    // A value from outside turns the reels to it. The same value again leaves them as they are.
    const show = (): void => {
      if (props.value !== undefined) made.value?.turn(props.value)
    }
    /** The owner answers a turn: the reels are put right if it did not follow. */
    const settle = async (): Promise<void> => {
      await nextTick()
      show()
    }
    watch(() => props.value, show, { flush: 'post' })
    return () => h('div', { role: 'group', 'data-glass-date-reel': '', ref: host })
  },
})

export type GlassDateReelProps = PropsOf<typeof GlassDateReel>
