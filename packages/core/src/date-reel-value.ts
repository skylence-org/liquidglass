/**
 * The value of a date reel and what its reels show, as plain arithmetic (no DOM): the value as fields
 * (an ISO string both ways), and the entries of each reel with their names. date-reel-model.ts is the
 * motion of one reel.
 */

export type DateReelMode = 'datetime' | 'date' | 'time'
export type ReelType = 'month' | 'day' | 'year' | 'hour' | 'minute' | 'dayPeriod'

export const mod = (a: number, n: number): number => ((a % n) + n) % n
export const pad2 = (v: number): string => String(v).padStart(2, '0')
export const daysIn = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** A value as numbers; `hour` runs 0 to 23. */
export type Fields = { year: number; month: number; day: number; hour: number; minute: number }

const DATETIME = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/u
const TIME = /^(\d{2}):(\d{2})/u
const BASE: Fields = { year: 2000, month: 1, day: 1, hour: 0, minute: 0 }

/** The fields of an ISO value of this mode ("2026-12-10T09:00", "2026-12-10" or "09:00"), or null if it is none. */
export function parseValue(mode: DateReelMode, text: string | null | undefined): Fields | null {
  if (typeof text !== 'string') return null
  let f: Fields
  if (mode === 'time') {
    const m = TIME.exec(text)
    if (m === null) return null
    f = { ...BASE, hour: Number(m[1]), minute: Number(m[2]) }
  } else {
    const m = DATETIME.exec(text)
    if (m === null) return null
    f = { ...BASE, year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
    if (mode === 'datetime' && m[4] !== undefined) f = { ...f, hour: Number(m[4]), minute: Number(m[5]) }
  }
  const ok =
    f.month >= 1 && f.month <= 12 && f.day >= 1 && f.day <= daysIn(f.year, f.month) && f.hour < 24 && f.minute < 60
  return ok ? f : null
}

/** The ISO value of these fields in this mode. */
export function formatValue(mode: DateReelMode, f: Fields): string {
  const time = `${pad2(f.hour)}:${pad2(f.minute)}`
  const date = `${String(f.year).padStart(4, '0')}-${pad2(f.month)}-${pad2(f.day)}`
  if (mode === 'time') return time
  return mode === 'date' ? date : `${date}T${time}`
}

/** These fields with some changed, the day kept inside its month. */
export function change(f: Fields, by: Partial<Fields>): Fields {
  const next = { ...f, ...by }
  return { ...next, day: Math.min(next.day, daysIn(next.year, next.month)) }
}

/** The fields kept between `min` and `max` (either may be null), as the value of this mode orders. */
export function clampFields(mode: DateReelMode, f: Fields, min: Fields | null, max: Fields | null): Fields {
  const text = formatValue(mode, f)
  if (min !== null && text < formatValue(mode, min)) return min
  if (max !== null && text > formatValue(mode, max)) return max
  return f
}

/** `now` as fields, on the minute step. */
export function nowFields(step: number, now: Date): Fields {
  const d = new Date(now)
  d.setMinutes(Math.round(d.getMinutes() / step) * step, 0, 0)
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
    hour: d.getHours(),
    minute: d.getMinutes(),
  }
}

/** What a reel shows: its entries (min + i × step, i < count), whether it goes round, and their names. */
export type Spec = {
  type: ReelType
  min: number
  count: number
  step: number
  cyclic: boolean
  /** How far Page Up and Down go, in entries. */
  page: number
  label: (value: number) => string
}

export type SpecSetup = {
  locale: string | undefined
  hour12: boolean
  minuteStep: number
  years: readonly [number, number]
}

/** The value of a reel (what its entries are named from) in these fields. */
export function reelValue(type: ReelType, f: Fields, hour12: boolean): number {
  if (type === 'dayPeriod') return f.hour >= 12 ? 1 : 0
  if (type === 'hour') return hour12 ? f.hour % 12 || 12 : f.hour
  return f[type]
}

/** What changes in the fields when a reel takes this value. */
export function reelChange(type: ReelType, value: number, f: Fields, hour12: boolean): Partial<Fields> {
  if (type === 'dayPeriod') return { hour: (f.hour % 12) + value * 12 }
  if (type === 'hour') return { hour: hour12 ? (value % 12) + (f.hour >= 12 ? 12 : 0) : value }
  return { [type]: value }
}

const round = (type: ReelType, min: number, count: number, label: (v: number) => string, page = 3): Spec => ({
  type,
  min,
  count,
  step: 1,
  cyclic: true,
  page,
  label,
})

function monthSpec(locale: string | undefined): Spec {
  const fmt = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const names = Array.from({ length: 12 }, (_, m) => fmt.format(Date.UTC(2001, m, 1)))
  return round('month', 1, 12, (v) => names[v - 1] ?? '')
}

function periodSpec(locale: string | undefined): Spec {
  const fmt = new Intl.DateTimeFormat(locale, { hour: 'numeric', hour12: true, timeZone: 'UTC' })
  const name = (h: number): string =>
    fmt.formatToParts(Date.UTC(2001, 0, 1, h)).find((p) => p.type === 'dayPeriod')?.value ?? (h < 12 ? 'AM' : 'PM')
  const names = [name(9), name(21)]
  return { ...round('dayPeriod', 0, 2, (v) => names[v] ?? '', 1), cyclic: false }
}

/** The entries of a reel of this type, named in this locale; the day count is the month's. */
export function specOf(type: ReelType, setup: SpecSetup, month: { year: number; month: number }): Spec {
  const { locale, hour12, minuteStep, years } = setup
  if (type === 'month') return monthSpec(locale)
  if (type === 'dayPeriod') return periodSpec(locale)
  if (type === 'year') {
    return { ...round(type, years[0], years[1] - years[0] + 1, String, 5), cyclic: false }
  }
  if (type === 'day') return round(type, 1, daysIn(month.year, month.month), String, 7)
  if (type === 'hour') return hour12 ? round(type, 1, 12, String) : round(type, 0, 24, pad2)
  const minute = round(type, 0, Math.floor(59 / minuteStep) + 1, pad2, Math.max(1, Math.round(10 / minuteStep)))
  return { ...minute, step: minuteStep }
}

const REEL_TYPES = new Set<string>(['month', 'day', 'year', 'hour', 'minute', 'dayPeriod'])

/** The reels of a mode, left to right, in the order this locale writes them. */
export function reelsOf(mode: DateReelMode, locale: string | undefined, hour12: boolean): ReelType[] {
  const parts = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hour12,
    timeZone: 'UTC',
  }).formatToParts(Date.UTC(2001, 0, 1, 13, 5))
  const order = parts.map((p) => p.type).filter((t, i, all): t is ReelType => REEL_TYPES.has(t) && all.indexOf(t) === i)
  const date = order.filter((t) => t === 'month' || t === 'day' || t === 'year')
  const clock = order.filter((t) => t === 'hour' || t === 'minute' || (hour12 && t === 'dayPeriod'))
  if (hour12 && !clock.includes('dayPeriod')) clock.push('dayPeriod')
  if (mode === 'date') return date
  return mode === 'time' ? clock : [...date, ...clock]
}

export const indexOf = (spec: Spec, value: number): number => Math.round((value - spec.min) / spec.step)
export const valueAt = (spec: Spec, i: number): number =>
  spec.min + (spec.cyclic ? mod(i, spec.count) : Math.max(0, Math.min(spec.count - 1, i))) * spec.step

/** The entry a reel lands on at `at` (an index), kept inside a reel that ends. */
export function land(spec: Spec, at: number): number {
  const i = Math.round(at)
  return spec.cyclic ? i : Math.max(0, Math.min(spec.count - 1, i))
}
