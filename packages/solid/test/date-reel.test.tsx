import { createSignal, type JSX } from 'solid-js'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassDateReel, type GlassDateReelProps } from '../src/index.ts'
import { cleanup, loadGlassCss, mount, must, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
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

const Reels = (props: GlassDateReelProps): JSX.Element => (
  <GlassDateReel aria-label="Send at" locale="en-US" hourCycle={24} intro={false} {...props} />
)
const START = '2026-12-10T09:00'

describe('GlassDateReel', () => {
  it('makes a spinbutton for each reel, which steps with the arrow keys and tells the new value', async () => {
    const told = vi.fn<Told>()
    await mount(() => <Reels defaultValue={START} onValueChange={told} />)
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
    await mount(() => (
      <form>
        <Reels defaultValue={START} name="when" />
      </form>
    ))
    press('day', 'ArrowUp')
    expect(new FormData(must(document.querySelector('form'))).get('when')).toBe('2026-12-11T09:00')
  })

  it('keeps the value it showed when it is made again for a new setting', async () => {
    const [step, setStep] = createSignal<1 | 5>(1)
    await mount(() => <Reels defaultValue={START} minuteStep={step()} />)
    press('day', 'ArrowUp')
    setStep(5)
    expect(input('day').value).toBe('11')
    expect(input('minute').step).toBe('5')
  })

  it('controlled: follows its owner, and turns to a value its owner sets without telling it again', async () => {
    const [value, setValue] = createSignal(START)
    const told = vi.fn<Told>()
    await mount(() => (
      <Reels
        value={value()}
        onValueChange={(next) => {
          told(next)
          setValue(next)
        }}
      />
    ))
    press('day', 'ArrowUp')
    expect(value()).toBe('2026-12-11T09:00')
    setValue('2027-03-04T17:30')
    await expect
      .poll(() => ['month', 'day', 'year', 'hour'].map((type) => reads(type)))
      .toEqual(['Mar', '4', '2027', '17'])
    expect(told).toHaveBeenCalledTimes(1)
  })

  it('puts the reels right when its owner does not follow a turn', async () => {
    await mount(() => <Reels value={START} />)
    press('day', 'ArrowUp')
    expect(reads('day')).toBe('11')
    await expect.poll(() => reads('day')).toBe('10')
  })

  it('does nothing while disabled', async () => {
    const told = vi.fn<Told>()
    await mount(() => <Reels defaultValue={START} disabled onValueChange={told} />)
    expect(input('day').disabled).toBe(true)
    press('day', 'ArrowUp')
    expect(told).not.toHaveBeenCalled()
  })

  it('takes its reels out when it is unmounted', async () => {
    const host = await mount(() => <Reels />)
    const group = must(host.querySelector('[data-glass-date-reel]'))
    unmount()
    expect(group.childElementCount).toBe(0)
  })
})
