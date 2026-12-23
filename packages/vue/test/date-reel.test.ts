import { h, shallowRef } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassDateReel } from '../src/index.ts'
import { cleanup, frames, mount, must, styled } from './support.ts'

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

const reels = (props: Record<string, unknown> = {}) =>
  h(GlassDateReel, { 'aria-label': 'Send at', locale: 'en-US', hourCycle: 24, intro: false, ...props })
const START = '2026-12-10T09:00'

describe('GlassDateReel', () => {
  it('renders the same markup on the server whatever the date and the language', async () => {
    const plain = await renderToString(h(GlassDateReel, { 'aria-label': 'Send at' }))
    expect(await renderToString(reels({ locale: 'ar-EG', mode: 'date', defaultValue: '2027-04-01' }))).toBe(plain)
    expect(plain).not.toContain('<input')
  })

  it('makes a spinbutton for each reel, which steps with the arrow keys and tells the new value', async () => {
    const told = vi.fn<Told>()
    await mount(() => reels({ defaultValue: START, onValueChange: told }))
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
    await mount(() => h('form', reels({ defaultValue: START, name: 'when' })))
    press('day', 'ArrowUp')
    expect(new FormData(must(document.querySelector('form'))).get('when')).toBe('2026-12-11T09:00')
  })

  it('keeps the value it showed when it is made again for a new setting', async () => {
    const minuteStep = shallowRef(1)
    await mount(() => reels({ defaultValue: START, minuteStep: minuteStep.value }))
    press('day', 'ArrowUp')
    minuteStep.value = 5
    await frames(2)
    expect(input('day').value).toBe('11')
    expect(input('minute').step).toBe('5')
  })

  it('takes v-model:value, and turns to a value its owner sets without telling it again', async () => {
    const value = shallowRef(START)
    const told = vi.fn<Told>()
    const answer = (next: string): void => {
      value.value = next
    }
    await mount(() => reels({ value: value.value, 'onUpdate:value': answer, onValueChange: told }))
    press('day', 'ArrowUp')
    expect(value.value).toBe('2026-12-11T09:00')
    value.value = '2027-03-04T17:30'
    await expect
      .poll(() => ['month', 'day', 'year', 'hour'].map((type) => reads(type)))
      .toEqual(['Mar', '4', '2027', '17'])
    expect(told).toHaveBeenCalledTimes(1)
  })

  it('puts the reels right when its owner does not follow a turn', async () => {
    await mount(() => reels({ value: START }))
    press('day', 'ArrowUp')
    expect(reads('day')).toBe('11')
    await expect.poll(() => reads('day')).toBe('10')
  })

  it('does nothing while disabled', async () => {
    const told = vi.fn<Told>()
    await mount(() => reels({ defaultValue: START, disabled: true, onValueChange: told }))
    expect(input('day').disabled).toBe(true)
    press('day', 'ArrowUp')
    expect(told).not.toHaveBeenCalled()
  })
})
