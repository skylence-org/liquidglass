import { signal } from '@angular/core'
import { FormControl, ReactiveFormsModule } from '@angular/forms'
import { GlassDateReel } from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)

const reel = (type: string): HTMLElement =>
  must(document.querySelector<HTMLElement>(`[data-glass-date-reel-reel="${type}"]`))
const input = (type: string): HTMLInputElement => must(reel(type).querySelector('input'))
const reads = (type: string): string | null => input(type).getAttribute('aria-valuetext')
const press = (type: string, key: string): void => {
  input(type).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}
type Told = (value: string) => void

const START = '2026-12-10T09:00'
const reels = (inputs = '', fields: Record<string, unknown> = {}): ReturnType<typeof render> =>
  render(
    `<form><div lgGlassDateReel aria-label="Send at" locale="en-US" [hourCycle]="24" [intro]="false" ${inputs}></div></form>`,
    [GlassDateReel, ReactiveFormsModule],
    fields,
  )

describe('GlassDateReel', () => {
  it('makes a spinbutton for each reel, which steps with the arrow keys and tells the new value', async () => {
    const told = vi.fn<Told>()
    await reels(`defaultValue="${START}" (valueChange)="told($event)"`, { told })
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
    await reels(`defaultValue="${START}" name="when"`)
    press('day', 'ArrowUp')
    expect(new FormData(must(document.querySelector('form'))).get('when')).toBe('2026-12-11T09:00')
  })

  it('keeps the value it showed when it is made again for a new setting', async () => {
    const step = signal(1)
    const fixture = await reels(`defaultValue="${START}" [minuteStep]="step()"`, { step })
    press('day', 'ArrowUp')
    step.set(5)
    await fixture.whenStable()
    expect(input('day').value).toBe('11')
    expect(input('minute').step).toBe('5')
  })

  it('controlled: follows its owner, and turns to a value its owner sets without telling it again', async () => {
    const value = signal(START)
    const told = vi.fn<Told>()
    const fixture = await reels('[(value)]="value" (valueChange)="told($event)"', { value, told })
    press('day', 'ArrowUp')
    expect(value()).toBe('2026-12-11T09:00')
    value.set('2027-03-04T17:30')
    await fixture.whenStable()
    await expect
      .poll(() => ['month', 'day', 'year', 'hour'].map((type) => reads(type)))
      .toEqual(['Mar', '4', '2027', '17'])
    expect(told).toHaveBeenCalledTimes(1)
  })

  it('puts the reels right when its owner does not follow a turn', async () => {
    await reels(`value="${START}"`)
    press('day', 'ArrowUp')
    expect(reads('day')).toBe('11')
    await expect.poll(() => reads('day')).toBe('10')
  })

  it('works with Angular forms: a control writes it, hears it and disables it', async () => {
    const control = new FormControl<string | null>(START)
    const fixture = await reels('[formControl]="control"', { control })
    press('day', 'ArrowUp')
    expect(control.value).toBe('2026-12-11T09:00')
    control.setValue('2027-03-04T17:30')
    await fixture.whenStable()
    await expect.poll(() => reads('month')).toBe('Mar')
    control.disable()
    await fixture.whenStable()
    expect(input('day').disabled).toBe(true)
  })

  it('does nothing while disabled', async () => {
    const told = vi.fn<Told>()
    await reels(`defaultValue="${START}" disabled (valueChange)="told($event)"`, { told })
    expect(input('day').disabled).toBe(true)
    press('day', 'ArrowUp')
    expect(told).not.toHaveBeenCalled()
  })

  it('takes its reels out when it is destroyed', async () => {
    const fixture = await reels()
    const group = must(document.querySelector('[data-glass-date-reel]'))
    expect(group.childElementCount).toBeGreaterThan(0)
    fixture.destroy()
    expect(group.childElementCount).toBe(0)
  })
})
