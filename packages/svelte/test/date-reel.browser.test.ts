import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassDateReel, type GlassDateReelProps } from '../src/index.ts'
import { cleanup, frames, must, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

const reel = (type: string): HTMLElement =>
  must(document.querySelector<HTMLElement>(`[data-glass-date-reel-reel="${type}"]`))
const input = (type: string): HTMLInputElement => must(reel(type).querySelector('input'))
const reads = (type: string): string | null => input(type).getAttribute('aria-valuetext')
const press = (type: string, key: string): void => {
  input(type).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}
type Told = (value: string) => void

const START = '2026-12-10T09:00'
const base: GlassDateReelProps = { 'aria-label': 'Send at', locale: 'en-US', hourCycle: 24, intro: false }
const show = async (props: GlassDateReelProps): Promise<void> => {
  render(GlassDateReel, props)
  await frames(2)
}

describe('GlassDateReel', () => {
  it('makes a spinbutton for each reel, which steps with the arrow keys and tells the new value', async () => {
    const told = vi.fn<Told>()
    await show({ ...base, defaultValue: START, onValueChange: told })
    expect([...document.querySelectorAll('input')].map((i) => i.getAttribute('aria-label'))).toEqual([
      'Month',
      'Day',
      'Year',
      'Hour',
      'Minute',
    ])
    press('day', 'ArrowUp')
    press('hour', 'ArrowDown')
    expect(told.mock.calls).toEqual([['2026-12-11T09:00'], ['2026-12-11T08:00']])
  })

  it('submits its value under its name', async () => {
    await show({ ...base, defaultValue: START, name: 'when' })
    press('day', 'ArrowUp')
    const form = document.createElement('form')
    const picker = must(document.querySelector('[data-glass-date-reel]'))
    picker.before(form)
    form.append(picker)
    expect(new FormData(form).get('when')).toBe('2026-12-11T09:00')
  })

  it('keeps the value it showed when it is made again for a new setting', async () => {
    const props = reactive<GlassDateReelProps>({ ...base, defaultValue: START, minuteStep: 1 })
    await show(props)
    press('day', 'ArrowUp')
    props.minuteStep = 5
    await frames(2)
    expect(input('day').value).toBe('11')
    expect(input('minute').step).toBe('5')
  })

  it('bound, it writes its value, and turns to one its owner sets without telling it again', async () => {
    const told = vi.fn<Told>()
    const props = reactive<GlassDateReelProps>({ ...base, value: START, onValueChange: told })
    await show(props)
    press('day', 'ArrowUp')
    expect(props.value).toBe('2026-12-11T09:00')
    props.value = '2027-03-04T17:30'
    await expect
      .poll(() => ['month', 'day', 'year', 'hour'].map((type) => reads(type)))
      .toEqual(['Mar', '4', '2027', '17'])
    expect(told).toHaveBeenCalledTimes(1)
  })

  it('bound to a function that refuses, it puts the reels right', async () => {
    const asked: (string | null | undefined)[] = []
    await show({
      ...base,
      get value() {
        return START
      },
      set value(next: string | null | undefined) {
        asked.push(next)
      },
    })
    press('day', 'ArrowUp')
    expect(asked).toEqual(['2026-12-11T09:00'])
    await expect.poll(() => reads('day')).toBe('10')
  })

  it('does nothing while disabled', async () => {
    const told = vi.fn<Told>()
    await show({ ...base, defaultValue: START, disabled: true, onValueChange: told })
    expect(input('day').disabled).toBe(true)
    press('day', 'ArrowUp')
    expect(told).not.toHaveBeenCalled()
  })
})
