import { createElement, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassDateReel, type GlassDateReelProps } from './index.ts'
import { frames, onClock } from './test-helpers.ts'

// The picker's look, as a page that imports glass.css has it.
beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

/** A handler that writes down what it is told. */
const record =
  (into: string[]) =>
  (value: string): void => {
    into.push(value)
  }

/** How far from the band's middle a lens row is, in px. */
const offset = (row: HTMLElement): number =>
  Math.abs(Number(/translate3d\(0px, (-?[\d.]+)px/u.exec(row.style.transform)?.[1] ?? 1e9))

const pointer = (y: number, type: string): PointerEvent =>
  new PointerEvent(type, { clientY: y, pointerId: 1, button: 0, bubbles: true, cancelable: true })

let root: Root | null = null
let host: HTMLElement | null = null

afterEach(() => {
  flushSync(() => {
    root?.unmount()
  })
  host?.remove()
  root = null
  host = null
})

function mount(node: ReactNode): void {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => {
    root?.render(node)
  })
}

async function render(node: ReactNode): Promise<void> {
  mount(node)
  await frames(2)
}

const reel = (type: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`[data-glass-date-reel-reel="${type}"]`)
  if (found === null) throw new Error(`no ${type} reel`)
  return found
}
const input = (type: string): HTMLInputElement => {
  const found = reel(type).querySelector('input')
  if (found === null) throw new Error(`no ${type} input`)
  return found
}
const press = (type: string, key: string): void => {
  input(type).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}
/** The row of the lens (the sharp copy inside the band) that is nearest the band's middle. */
const shown = (type: string): string => {
  const rows = [...reel(type).querySelectorAll<HTMLElement>('[data-glass-date-reel-lens] > *')]
  return rows.toSorted((a, b) => offset(a) - offset(b))[0]?.textContent ?? ''
}

const base: GlassDateReelProps = {
  'aria-label': 'Send at',
  defaultValue: '2026-12-10T09:00',
  locale: 'en-US',
  hourCycle: 24,
  intro: false,
}

describe('GlassDateReel', () => {
  it('renders the same markup on the server whatever the date and the language (their review 34)', () => {
    const plain = renderToString(createElement(GlassDateReel, { 'aria-label': 'Send at' }))
    expect(plain).toBe('<div role="group" aria-label="Send at" data-glass-date-reel=""></div>')
    for (const props of [
      { locale: 'de-DE' },
      { locale: 'ar-EG', mode: 'date' as const },
      { defaultValue: '2027-04-01T10:00' },
    ]) {
      expect(renderToString(createElement(GlassDateReel, { 'aria-label': 'Send at', ...props }))).toBe(plain)
    }
  })

  it('makes a group of spinbuttons, one for each reel, named and read out as the entry', async () => {
    await render(<GlassDateReel {...base} />)
    const group = document.querySelector('[data-glass-date-reel]')
    expect(group?.getAttribute('role')).toBe('group')
    expect(group?.getAttribute('aria-label')).toBe('Send at')
    const inputs = [...document.querySelectorAll('input')]
    expect(inputs.map((i) => i.getAttribute('aria-label'))).toEqual(['Month', 'Day', 'Year', 'Hour', 'Minute'])
    expect(inputs.every((i) => i.type === 'number')).toBe(true)
    expect(input('month').getAttribute('aria-valuetext')).toBe('Dec')
    expect(input('minute').getAttribute('aria-valuetext')).toBe('00')
    expect(input('year').min).toBe(String(new Date().getFullYear() - 100))
    expect(shown('month')).toBe('Dec')
    expect(shown('day')).toBe('10')
    expect(shown('hour')).toBe('09')
  })

  it('writes the reels in the order of the language, and a 12 hour clock with AM/PM', async () => {
    await render(<GlassDateReel {...base} locale="de-DE" />)
    expect(
      [...document.querySelectorAll('[data-glass-date-reel-reel]')].map(
        (r) => (r as HTMLElement).dataset['glassDateReelReel'],
      ),
    ).toEqual(['day', 'month', 'year', 'hour', 'minute'])
    expect(input('month').getAttribute('aria-valuetext')).toBe('Dez')
  })

  it('gives a 12 hour clock an AM/PM reel', async () => {
    await render(<GlassDateReel {...base} hourCycle={12} defaultValue="2026-12-10T21:05" />)
    expect(input('hour').getAttribute('aria-valuetext')).toBe('9')
    expect(input('dayPeriod').getAttribute('aria-valuetext')).toBe('PM')
    expect(shown('dayPeriod')).toBe('PM')
  })

  it('shows only the reels of its mode', async () => {
    await render(<GlassDateReel {...base} mode="time" defaultValue="23:45" />)
    expect(document.querySelectorAll('input').length).toBe(2)
    expect(input('hour').value).toBe('23')
  })

  it('submits the ISO value under its name, in a form', async () => {
    const form = document.createElement('form')
    document.body.append(form)
    root = createRoot(form)
    flushSync(() => {
      root?.render(<GlassDateReel {...base} name="when" />)
    })
    await frames(2)
    expect(new FormData(form).get('when')).toBe('2026-12-10T09:00')
    press('day', 'ArrowUp')
    expect(new FormData(form).get('when')).toBe('2026-12-11T09:00')
    flushSync(() => {
      root?.unmount()
    })
    root = null
    form.remove()
  })

  it('steps with the arrow keys at once, going round past the last entry', async () => {
    const said: string[] = []
    await render(<GlassDateReel {...base} onValueChange={record(said)} />)
    input('day').focus()
    press('day', 'ArrowUp')
    expect(said).toEqual(['2026-12-11T09:00'])
    press('day', 'ArrowDown')
    press('day', 'ArrowDown')
    expect(said.at(-1)).toBe('2026-12-09T09:00')
    press('month', 'ArrowUp')
    expect(said.at(-1)).toBe('2026-01-09T09:00')
    press('hour', 'ArrowDown')
    press('hour', 'ArrowDown')
    press('hour', 'ArrowDown')
    expect(said.at(-1)).toBe('2026-01-09T06:00')
  })

  it('goes by Page Up and Down, and to the first and last entry with Home and End; the year stops at its ends', async () => {
    const said: string[] = []
    const year = new Date().getFullYear()
    await render(<GlassDateReel {...base} onValueChange={record(said)} />)
    press('year', 'End')
    expect(said.at(-1)).toBe(`${year + 20}-12-10T09:00`)
    const count = said.length
    press('year', 'ArrowUp')
    expect(said.length).toBe(count)
    press('year', 'Home')
    expect(said.at(-1)).toBe(`${year - 100}-12-10T09:00`)
    press('year', 'PageUp')
    expect(said.at(-1)).toBe(`${year - 95}-12-10T09:00`)
    press('minute', 'End')
    expect(said.at(-1)).toBe(`${year - 95}-12-10T09:59`)
    press('minute', 'Home')
    press('hour', 'PageDown')
    expect(said.at(-1)).toBe(`${year - 95}-12-10T06:00`)
  })

  it('steps the minute reel by minuteStep', async () => {
    const said: string[] = []
    await render(<GlassDateReel {...base} minuteStep={15} onValueChange={record(said)} />)
    press('minute', 'ArrowUp')
    press('minute', 'ArrowUp')
    expect(said.at(-1)).toBe('2026-12-10T09:30')
    press('minute', 'ArrowDown')
    press('minute', 'ArrowDown')
    press('minute', 'ArrowDown')
    // The minute reel goes round and does not carry into the hour.
    expect(said.at(-1)).toBe('2026-12-10T09:45')
  })

  it('keeps the day inside a shorter month, and turns the day reel to it', async () => {
    const said: string[] = []
    await render(<GlassDateReel {...base} defaultValue="2026-01-31T09:00" onValueChange={record(said)} />)
    press('month', 'ArrowUp')
    expect(said).toEqual(['2026-02-28T09:00'])
    await expect.poll(() => shown('day')).toBe('28')
    expect(input('day').max).toBe('28')
    expect(input('day').getAttribute('aria-valuetext')).toBe('28')
  })

  it('takes a typed number into the reel it is typed in', async () => {
    const said: string[] = []
    await render(<GlassDateReel {...base} onValueChange={record(said)} />)
    const day = input('day')
    day.focus()
    day.value = '2'
    day.dispatchEvent(new Event('input', { bubbles: true }))
    day.value = '25'
    day.dispatchEvent(new Event('input', { bubbles: true }))
    expect(said.at(-1)).toBe('2026-12-25T09:00')
    // Out of range: ignored.
    day.value = '40'
    day.dispatchEvent(new Event('input', { bubbles: true }))
    expect(said.at(-1)).toBe('2026-12-25T09:00')
    await expect.poll(() => shown('day')).toBe('25')
  })

  it('keeps the value between min and max', async () => {
    const said: string[] = []
    await render(<GlassDateReel {...base} min="2026-12-05T00:00" max="2026-12-12T23:59" onValueChange={record(said)} />)
    expect(input('year').min).toBe('2026')
    expect(input('year').max).toBe('2026')
    for (let i = 0; i < 5; i++) press('day', 'ArrowUp')
    expect(said.at(-1)).toBe('2026-12-12T23:59')
    await expect.poll(() => shown('day')).toBe('12')
  })

  it('does nothing when disabled or read-only', async () => {
    const said: string[] = []
    await render(<GlassDateReel {...base} disabled onValueChange={record(said)} />)
    expect([...document.querySelectorAll('input')].every((i) => i.disabled)).toBe(true)
    expect(document.querySelector<HTMLElement>('[data-glass-date-reel]')?.dataset['disabled']).toBe('')
    press('day', 'ArrowUp')
    expect(said).toEqual([])
    flushSync(() => {
      root?.render(<GlassDateReel {...base} readOnly onValueChange={record(said)} />)
    })
    await frames(2)
    press('day', 'ArrowUp')
    reel('day').dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }))
    await frames(30)
    expect(said).toEqual([])
    expect(input('day').readOnly).toBe(true)
  })

  it('turns a reel with the wheel, and the page does not scroll', async () => {
    const said: string[] = []
    await render(<GlassDateReel {...base} onValueChange={record(said)} />)
    const event = new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })
    reel('day').dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    await expect.poll(() => said.at(-1)).toBe('2026-12-12T09:00')
  })

  it('keeps its value when a setting changes, and shows a controlled value, without saying it again', async () => {
    const said: string[] = []
    function Page(): ReactNode {
      const [value, setValue] = useState('2026-12-10T09:00')
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setValue('2027-03-04T17:30')
            }}
          >
            set
          </button>
          <GlassDateReel
            {...base}
            defaultValue={undefined}
            value={value}
            onValueChange={(v) => {
              record(said)(v)
              setValue(v)
            }}
          />
        </>
      )
    }
    await render(<Page />)
    press('day', 'ArrowUp')
    expect(said).toEqual(['2026-12-11T09:00'])
    document.querySelector('button')?.click()
    await expect.poll(() => shown('year')).toBe('2027')
    await expect.poll(() => shown('hour')).toBe('17')
    await expect.poll(() => shown('minute')).toBe('30')
    expect(said).toEqual(['2026-12-11T09:00'])
  })

  it('puts the reels right when a controlled value does not follow what the user turned', async () => {
    await render(<GlassDateReel {...base} defaultValue={undefined} value="2026-12-10T09:00" onValueChange={() => {}} />)
    press('day', 'ArrowUp')
    expect(input('day').getAttribute('aria-valuetext')).toBe('11')
    await expect.poll(() => input('day').getAttribute('aria-valuetext')).toBe('10')
    await expect.poll(() => shown('day')).toBe('10')
  })

  it('keeps an uncontrolled value when it is made again for a new setting', async () => {
    const said: string[] = []
    await render(<GlassDateReel {...base} onValueChange={record(said)} />)
    press('day', 'ArrowUp')
    flushSync(() => {
      root?.render(<GlassDateReel {...base} minuteStep={5} onValueChange={record(said)} />)
    })
    await frames(2)
    expect(input('day').value).toBe('11')
    expect(input('minute').step).toBe('5')
  })

  it('leaves a flick that is still gliding alone when the value changes from outside (their review 10)', async () => {
    const said: string[] = []
    function Page(): ReactNode {
      const [value, setValue] = useState('2026-12-10T09:00')
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setValue('2027-01-10T09:00')
            }}
          >
            next month
          </button>
          <GlassDateReel
            {...base}
            defaultValue={undefined}
            value={value}
            onValueChange={(v) => {
              record(said)(v)
              setValue(v)
            }}
          />
        </>
      )
    }
    await render(<Page />)
    // The flick, its speed and its glide on a clock run by hand: its speed is the frames between the moves, not the
    // pace of the page.
    const by = onClock()
    try {
      const day = reel('day')
      day.setPointerCapture = () => {}
      day.dispatchEvent(pointer(300, 'pointerdown'))
      for (const y of [296, 292, 288]) {
        // Each move is a frame after the one before: the flick has a speed.
        by.frame()
        day.dispatchEvent(pointer(y, 'pointermove'))
      }
      day.dispatchEvent(pointer(288, 'pointerup'))
      expect(said).toEqual([])
      // The flick glides on: the month turns from outside while it does.
      document.querySelector('button')?.click()
      await by.until(() => shown('month') === 'Jan')
      expect(input('day').getAttribute('aria-valuetext')).toBe('10')
      await by.until(() => said.length > 0)
      const last = String(said.at(-1))
      expect(last.startsWith('2027-01-')).toBe(true)
      expect(last.slice(8, 10)).not.toBe('10')
      expect(Number(last.slice(8, 10))).toBeGreaterThan(10)
    } finally {
      by.stop()
    }
  }, 15000)

  it('puts the element back as it was found when it goes', async () => {
    await render(<GlassDateReel {...base} />)
    const group = document.querySelector('[data-glass-date-reel]')
    expect(group?.childElementCount).toBeGreaterThan(0)
    flushSync(() => {
      root?.unmount()
    })
    root = null
    expect(group?.childElementCount).toBe(0)
  })
})
