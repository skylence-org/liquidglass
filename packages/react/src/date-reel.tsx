import { type GlassDateReelOptions } from '@skylence-ai/liquidglass'
import { useRef, type ComponentPropsWithoutRef, type ReactElement, type Ref } from 'react'

import { useDateReel } from './use-date-reel.ts'

export type GlassDateReelProps = Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'defaultValue' | 'onChange'> & {
  /** The picker's ref. */
  ref?: Ref<HTMLDivElement> | undefined
  /** Which reels: date and time (default), the date alone, or the time alone. */
  mode?: GlassDateReelOptions['mode']
  /** The value as an ISO string ("2026-12-10T09:00", "2026-12-10" or "09:00"). Pass it to control the picker. */
  value?: string | null | undefined
  /** The value it starts with when uncontrolled. Left out, the reels start at now and there is no value until one is turned. */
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

/** Gives a ref (a function or an object) the node. */
function setRef(ref: Ref<HTMLDivElement> | undefined, node: HTMLDivElement | null): void {
  if (typeof ref === 'function') ref(node)
  else if (ref !== undefined && ref !== null) ref.current = node
}

/**
 * Date and time reels that turn through one band, after Liquid Glass UI's GlassDateReel. Not glass: a
 * flat band, no canvas, so it is the same with WebGL2 off. Every reel has a number input over it (a
 * spinbutton: arrow keys, Page Up and Down, Home and End, typing, the form, and the screen reader are
 * the browser's), the group takes `aria-label` or `aria-labelledby`. The reels are made in the
 * browser, after hydration, so the server's markup is the same whatever the date and language; props
 * other than those below go to the outer div.
 */
export function GlassDateReel({
  ref,
  value,
  defaultValue,
  onValueChange,
  mode,
  min,
  max,
  hourCycle,
  locale,
  minuteStep,
  intro,
  disabled,
  readOnly,
  name,
  form,
  ...props
}: GlassDateReelProps): ReactElement {
  const host = useRef<HTMLDivElement | null>(null)
  const setup = { mode, min, max, hourCycle, locale, minuteStep, intro, disabled, readOnly, name, form }
  useDateReel(host, setup, { value, defaultValue, onValueChange })
  return (
    <div
      role="group"
      {...props}
      data-glass-date-reel=""
      ref={(node) => {
        host.current = node
        setRef(ref, node)
      }}
    />
  )
}
