import { describe, expect, it } from 'vite-plus/test'

import {
  DATE_REEL,
  dragPosition,
  introFrom,
  makeReel,
  release,
  rowLook,
  settle,
  shorterWay,
  stepReel,
  tapRows,
  wheel,
  type Reel,
} from './date-reel-model.ts'
import {
  change,
  clampFields,
  formatValue,
  parseValue,
  reelChange,
  reelsOf,
  reelValue,
  specOf,
  valueAt,
  type Fields,
  type SpecSetup,
} from './date-reel-value.ts'

const setup: SpecSetup = { locale: 'en-US', hour12: false, minuteStep: 1, years: [2020, 2030] }
const at = (f: Partial<Fields> = {}): Fields => ({ year: 2026, month: 12, day: 10, hour: 9, minute: 0, ...f })

/** Runs a reel frame by frame (1/60 s) until it rests; returns the frames and the values it landed on. */
function run(reel: Reel, limit = 2000): { frames: number; landed: number[] } {
  const landed: number[] = []
  let frames = 0
  for (; frames < limit; frames++) {
    const step = stepReel(reel, 1 / 60, false)
    if (step.landed !== null) landed.push(step.landed)
    if (!step.moving) break
  }
  return { frames: frames + 1, landed }
}

describe('the value', () => {
  it('reads and writes the ISO value of each mode', () => {
    expect(parseValue('datetime', '2026-12-10T09:05')).toEqual(at({ minute: 5 }))
    expect(parseValue('date', '2026-12-10')).toEqual(at({ hour: 0 }))
    expect(parseValue('time', '23:45')).toMatchObject({ hour: 23, minute: 45 })
    expect(formatValue('datetime', at({ minute: 5 }))).toBe('2026-12-10T09:05')
    expect(formatValue('date', at())).toBe('2026-12-10')
    expect(formatValue('time', at())).toBe('09:00')
  })

  it('refuses what is not a value', () => {
    for (const text of ['2026-13-01', '2026-02-30', 'tomorrow', '', null, undefined]) {
      expect(parseValue('date', text)).toBeNull()
    }
    expect(parseValue('time', '24:00')).toBeNull()
    expect(parseValue('time', '10:60')).toBeNull()
  })

  it('keeps the day inside a shorter month', () => {
    expect(change(at({ month: 1, day: 31 }), { month: 2 }).day).toBe(28)
    expect(change(at({ year: 2024, month: 1, day: 31 }), { month: 2 }).day).toBe(29)
  })

  it('keeps the value between min and max', () => {
    const min = at({ day: 5 })
    const max = at({ day: 20 })
    expect(clampFields('datetime', at({ day: 1 }), min, max)).toEqual(min)
    expect(clampFields('datetime', at({ day: 30 }), min, max)).toEqual(max)
    expect(clampFields('datetime', at({ day: 10 }), min, max)).toEqual(at({ day: 10 }))
  })
})

describe('the entries', () => {
  it('names the months in the locale and counts the days of the month', () => {
    expect(specOf('month', setup, at()).label(3)).toBe('Mar')
    expect(specOf('month', { ...setup, locale: 'de-DE' }, at()).label(3)).toMatch(/^Mär/u)
    expect(specOf('day', setup, at({ month: 2, year: 2025 })).count).toBe(28)
    expect(specOf('day', setup, at({ month: 2, year: 2024 })).count).toBe(29)
  })

  it('runs the year reel between the bounds, ending there, and the others round', () => {
    const year = specOf('year', setup, at())
    expect([year.min, year.count, year.cyclic]).toEqual([2020, 11, false])
    for (const type of ['month', 'day', 'hour', 'minute'] as const) expect(specOf(type, setup, at()).cyclic).toBe(true)
  })

  it('steps the minute reel by minuteStep and writes it in two digits', () => {
    const minute = specOf('minute', { ...setup, minuteStep: 15 }, at())
    expect([minute.count, minute.step, minute.label(45)]).toEqual([4, 15, '45'])
    expect(specOf('minute', setup, at()).label(5)).toBe('05')
  })

  it('maps the hour and AM/PM of a 12 hour clock to the 24 hour field and back', () => {
    const table = [
      [0, 12, 0],
      [1, 1, 0],
      [11, 11, 0],
      [12, 12, 1],
      [13, 1, 1],
      [23, 11, 1],
    ] as const
    for (const [hour, shown, period] of table) {
      expect(reelValue('hour', at({ hour }), true)).toBe(shown)
      expect(reelValue('dayPeriod', at({ hour }), true)).toBe(period)
      const back = reelChange('hour', shown, at({ hour: period * 12 }), true)
      expect(back.hour).toBe(hour)
    }
    expect(reelChange('dayPeriod', 1, at({ hour: 9 }), true)).toEqual({ hour: 21 })
    expect(reelChange('dayPeriod', 0, at({ hour: 21 }), true)).toEqual({ hour: 9 })
  })

  it('orders the reels as the locale writes them', () => {
    expect(reelsOf('datetime', 'en-US', true)).toEqual(['month', 'day', 'year', 'hour', 'minute', 'dayPeriod'])
    expect(reelsOf('datetime', 'de-DE', false)).toEqual(['day', 'month', 'year', 'hour', 'minute'])
    expect(reelsOf('time', 'en-US', false)).toEqual(['hour', 'minute'])
    expect(reelsOf('date', 'ja-JP', false)).toEqual(['year', 'month', 'day'])
  })
})

describe('the drum', () => {
  it('lays the band row flat and turns the others away (20° a row, cos^1.5)', () => {
    expect(rowLook(0).transform).toBe('translate3d(0px, 0.00px, 0px) scale(1.0000, 1.0000)')
    expect(rowLook(0).opacity).toBe('1.000')
    expect(Number(rowLook(1).opacity)).toBeCloseTo(Math.cos((20 * Math.PI) / 180) ** 1.5, 3)
    expect(rowLook(5).visible).toBe(false)
    expect(rowLook(4).visible).toBe(true)
  })
})

const day = (value: number): Reel => makeReel(specOf('day', setup, at()), value)

describe('one reel turning', () => {
  it('settles on a spring of ω 17.5, ζ 1.04 and lands on the value it was sent to', () => {
    const reel = day(10)
    settle(reel, reel.target + 3, { commit: true })
    const { frames, landed } = run(reel)
    expect(landed).toEqual([13])
    expect(reel.pos).toBe(reel.target)
    // The recorded settle of three rows: well under a second and well over a quarter.
    expect(frames).toBeGreaterThan(20)
    expect(frames).toBeLessThan(60)
  })

  it("commits nothing for a motion that is not the user's, or for the entry it already holds", () => {
    const reel = day(10)
    settle(reel, reel.target + 2)
    expect(run(reel).landed).toEqual([])
    reel.value = valueAt(reel.spec, reel.target)
    settle(reel, reel.target, { commit: true })
    expect(run(reel).landed).toEqual([])
  })

  it('goes round a reel that goes round, by the shorter way', () => {
    const reel = makeReel(specOf('month', setup, at()), 12)
    expect(shorterWay(reel, 1)).toBe(reel.target + 1)
    expect(shorterWay(day(2), 30)).toBe(day(2).target - 3)
    const wrapped = makeReel(specOf('month', setup, at()), 12)
    settle(wrapped, shorterWay(wrapped, 2), { commit: true })
    expect(run(wrapped).landed).toEqual([2])
    expect(wrapped.target).toBe(1)
  })

  it('stops a reel that ends at its ends, and stretches past them on a rubber band', () => {
    const year = specOf('year', setup, at())
    expect(dragPosition(year, -2)).toBeLessThan(0)
    expect(dragPosition(year, -2)).toBeGreaterThan(-2)
    expect(dragPosition(year, -1e6)).toBeGreaterThan(-DATE_REEL.stretch.limit)
    expect(dragPosition(year, 5)).toBe(5)
    expect(dragPosition(specOf('month', setup, at()), -7)).toBe(-7)
    const reel = makeReel(year, 2020)
    reel.pos = -1.2
    release(reel, 0)
    expect(run(reel).landed).toEqual([])
    expect(reel.pos).toBe(0)
  })

  it('lands a flick on an entry, further for a faster flick, and never past the end', () => {
    const slow = day(10)
    slow.pos = 9.4
    release(slow, 6)
    expect(slow.motion).toBe('glide')
    const fast = day(10)
    fast.pos = 9.4
    release(fast, 18)
    expect(fast.target).toBeGreaterThan(slow.target)
    expect(Number.isInteger(fast.target)).toBe(true)
    const end = makeReel(specOf('year', setup, at()), 2029)
    end.pos = 9.5
    release(end, 40)
    expect(end.target).toBeLessThanOrEqual(10)
    expect(run(end).landed.at(-1)).toBeLessThanOrEqual(2030)
  })

  it('lands the wheel on the nearest entry once it has stopped', () => {
    const reel = day(10)
    wheel(reel, 2.3)
    const { landed } = run(reel)
    expect(landed).toEqual([12])
  })

  // Their 3.4.23: under reduced motion the wheel still adds small turns up, and the value is taken once it has stopped.
  it('adds small wheel turns up under reduced motion, and lands once the wheel has stopped', () => {
    const reel = day(10)
    for (let i = 0; i < 4; i++) {
      wheel(reel, 0.3)
      expect(stepReel(reel, 1 / 60, true).landed).toBeNull()
    }
    const landed = Array.from({ length: 30 }, () => stepReel(reel, 1 / 60, true).landed).filter((l) => l !== null)
    expect(landed).toEqual([11])
  })

  it('turns a tap above or below the band into rows of the round drum', () => {
    expect(tapRows(0)).toBe(0)
    // A row's height up the drum is less than a row of its arc: asin(36 / 120.96) / 20°.
    expect(tapRows(36)).toBeCloseTo(0.866, 3)
    expect(tapRows(-36)).toBeCloseTo(-0.866, 3)
    expect(Math.abs(tapRows(1e6))).toBeCloseTo(90 / 20, 6)
  })

  it('brings each reel in from a few rows back, further for each reel after the first', () => {
    const reel = day(10)
    expect(introFrom(reel, 0)).toBe(reel.target - DATE_REEL.intro)
    expect(introFrom(reel, 2)).toBe(reel.target - DATE_REEL.intro - 2)
    const year = makeReel(specOf('year', setup, at()), 2020)
    expect(introFrom(year, 0)).toBe(DATE_REEL.intro)
  })

  it('jumps to the entry under reduced motion', () => {
    const reel = day(10)
    settle(reel, reel.target + 4, { commit: true, wait: 0.5 })
    const step = stepReel(reel, 1 / 60, true)
    expect(step).toEqual({ moving: false, landed: 14 })
    expect(valueAt(reel.spec, reel.target)).toBe(14)
  })
})
