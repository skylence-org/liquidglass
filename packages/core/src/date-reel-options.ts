import type { DateReelMode } from './date-reel-value.ts'

export type GlassDateReelOptions = {
  /** Which reels: date and time (default), the date alone, or the time alone. */
  mode?: DateReelMode | undefined
  /** The value it starts with, as an ISO string ("2026-12-10T09:00", "2026-12-10" or "09:00"). Left out, the reels start at now and there is no value until one is turned. */
  value?: string | null | undefined
  /** Runs once a reel has come to rest on a new entry, and at once on a change from the keyboard. Not for `setValue`. */
  onValueChange?: ((value: string) => void) | undefined
  /** The earliest value (ISO). Also where the year reel begins (default: 100 years back). */
  min?: string | undefined
  /** The latest value (ISO). Also where the year reel ends (default: 20 years ahead). */
  max?: string | undefined
  /** A 12 or 24 hour clock. Default: the locale's. */
  hourCycle?: 12 | 24 | undefined
  /** The language of the month names, AM/PM and the order of the reels. Default: the page's (`<html lang>`, followed while the picker is on the page). */
  locale?: string | undefined
  /** Minutes between two entries of the minute reel: 1 (default), 5, 10, 15 or 30. */
  minuteStep?: 1 | 5 | 10 | 15 | 30 | undefined
  /** The reels turn in, one after another, the first time half of the picker is seen. Default true. */
  intro?: boolean | undefined
  disabled?: boolean | undefined
  readOnly?: boolean | undefined
  /** An `<input type="hidden">` of this name holds the ISO value, for a form. */
  name?: string | undefined
  /** The form that hidden input belongs to. */
  form?: string | undefined
}

export type GlassDateReel = {
  /** The value (ISO), or null while none was given or chosen. */
  readonly value: string | null
  /** Turns the reels to a value from outside, on a soft spring. Runs no `onValueChange`. The same value again leaves the reels as they are. */
  setValue(value: string | null): void
  /** Takes the reels out and puts the element back as it was found. */
  destroy(): void
}
