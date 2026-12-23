import { createDateReel, type GlassDateReelOptions } from '@skylence-ai/liquidglass'
import { createEffect, on, splitProps, type ComponentProps, type JSX } from 'solid-js'

import { give } from './field.ts'
import { useMade } from './made.ts'

export type GlassDateReelProps = Omit<ComponentProps<'div'>, 'children'> & {
  /** Which reels: date and time (default), the date alone, or the time alone. */
  mode?: GlassDateReelOptions['mode']
  /** The value as an ISO string ("2026-12-10T09:00", "2026-12-10" or "09:00"), for a picker its owner keeps (with `onValueChange`). */
  value?: string | null | undefined
  /** The value it starts with, for one of its own. Left out, the reels start at now and there is no value until one is turned. */
  defaultValue?: string | null | undefined
  /** Runs once a reel has come to rest on a new entry, and at once on a change from the keyboard. */
  onValueChange?: ((value: string) => void) | undefined
  /** The earliest value (ISO). Also where the year reel begins (default: 100 years back). */
  min?: string | undefined
  /** The latest value (ISO). Also where the year reel ends (default: 20 years ahead). */
  max?: string | undefined
  /** A 12 or 24 hour clock. Default: the locale's. */
  hourCycle?: GlassDateReelOptions['hourCycle']
  /** The language of the month names, AM/PM and the order of the reels. Default: the page's. */
  locale?: string | undefined
  /** Minutes between two entries of the minute reel: 1 (default), 5, 10, 15 or 30. */
  minuteStep?: GlassDateReelOptions['minuteStep']
  /** The reels turn in, one after another, the first time half of the picker is seen. Default true. */
  intro?: boolean | undefined
  disabled?: boolean | undefined
  readOnly?: boolean | undefined
  /** Submits the ISO value under this name, through a hidden input. */
  name?: string | undefined
  /** The form that hidden input belongs to. */
  form?: string | undefined
}

/**
 * Date and time reels that turn through one band, after Liquid Glass UI's GlassDateReel. Not glass: a
 * flat band, no canvas, so it is the same with WebGL2 off. Every reel has a number input over it (a
 * spinbutton: arrow keys, Page Up and Down, Home and End, typing, the form, and the screen reader are
 * the browser's), the group takes `aria-label` or `aria-labelledby`. The reels are made in the
 * browser, after hydration, so the server's markup is the same whatever the date and language; props
 * other than those below go to the outer div.
 */
export function GlassDateReel(props: GlassDateReelProps): JSX.Element {
  const [setup, local, rest] = splitProps(
    props,
    ['mode', 'min', 'max', 'hourCycle', 'locale', 'minuteStep', 'intro', 'disabled', 'readOnly', 'name', 'form'],
    ['value', 'defaultValue', 'onValueChange', 'ref'],
  )
  let host: HTMLDivElement | undefined
  // What the reels showed when they were taken down to be made again.
  let kept: string | null = null
  const made = useMade(
    () => host,
    () => ({ ...setup }),
    (node, options) => {
      const reels = createDateReel(node, {
        ...options,
        value: local.value === undefined ? (kept ?? local.defaultValue) : local.value,
        onValueChange: (next) => {
          local.onValueChange?.(next)
          // The owner has answered: the reels are put right if it did not follow, once they are done with this turn.
          queueMicrotask(show)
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
  function show(): void {
    if (local.value !== undefined) made()?.turn(local.value)
  }
  createEffect(on(() => local.value, show, { defer: true }))
  return (
    <div
      role="group"
      {...rest}
      data-glass-date-reel=""
      ref={(node) => {
        host = node
        give(local.ref, node)
      }}
    />
  )
}
