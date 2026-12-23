import { createSignal } from 'solid-js'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassTabPanel, GlassTabs, type GlassTabOption } from '../src/index.ts'
import { cleanup, loadGlassCss, mount, must, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
})
afterEach(cleanup)

const OPTIONS: GlassTabOption[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]
const tab = (value: string): HTMLElement =>
  must(document.querySelector<HTMLElement>(`[role=tab][data-value="${value}"]`))
const selected = (): string | null =>
  document.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.dataset['value'] ?? null
const base = { 'aria-label': 'Range', tier: 'css', options: OPTIONS } as const

describe('GlassTabs', () => {
  it('uncontrolled: a click selects and says so once; the panel follows, and the tab names it', async () => {
    const heard = vi.fn<(value: string) => void>()
    const page = await mount(() => (
      <GlassTabs {...base} onValueChange={heard}>
        <GlassTabPanel value="day">Days</GlassTabPanel>
        <GlassTabPanel value="month">Months</GlassTabPanel>
      </GlassTabs>
    ))
    const panel = (): HTMLElement => must(page.querySelector<HTMLElement>('[role=tabpanel]:not([hidden])'))
    expect(selected()).toBe('day')
    expect(panel().textContent).toBe('Days')
    tab('month').click()
    expect(selected()).toBe('month')
    expect(heard).toHaveBeenCalledExactlyOnceWith('month')
    expect(panel().textContent).toBe('Months')
    expect(panel().getAttribute('aria-labelledby')).toBe(tab('month').id)
    expect(tab('month').getAttribute('aria-controls')).toBe(panel().id)
  })

  it('moves with the arrow keys and Home, and skips a disabled tab', async () => {
    const options = OPTIONS.map(({ value, label }) => ({ value, label, disabled: value === 'week' }))
    await mount(() => <GlassTabs {...base} options={options} />)
    tab('day').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(selected()).toBe('month')
    expect(document.activeElement).toBe(tab('month'))
    await userEvent.keyboard('{Home}')
    expect(selected()).toBe('day')
  })

  it('a column is vertical by itself: the keys and the attribute, and the markup says neither', async () => {
    await mount(() => <GlassTabs {...base} style={{ 'flex-direction': 'column' }} />)
    const list = must(document.querySelector<HTMLElement>('[data-glass-tabs]'))
    expect(list.getAttribute('aria-orientation')).toBe('vertical')
    // (glass.css lays a list of this mark out as a column: the tabs would never turn back.)
    expect(Object.hasOwn(list.dataset, 'orientation')).toBe(false)
    tab('day').focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(selected()).toBe('week')
  })

  it('manual activation: arrows move focus, Enter selects', async () => {
    await mount(() => <GlassTabs {...base} activation="manual" />)
    tab('day').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(selected()).toBe('day')
    await userEvent.keyboard('{Enter}')
    expect(selected()).toBe('week')
  })

  it('controlled: a choice is reported and nothing moves until the value does, which is not reported', async () => {
    const heard = vi.fn<(value: string) => void>()
    const [value, setValue] = createSignal('day')
    await mount(() => <GlassTabs {...base} value={value()} onValueChange={heard} />)
    tab('week').click()
    expect(heard.mock.calls).toEqual([['week']])
    expect(selected()).toBe('day')
    setValue('month')
    expect(selected()).toBe('month')
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('controlled; null selects none, and the first tab is the one tab stop', async () => {
    const [value, setValue] = createSignal<string | null>(null)
    await mount(() => <GlassTabs {...base} value={value()} onValueChange={(next) => void setValue(next)} />)
    expect(selected()).toBeNull()
    expect(OPTIONS.map((o) => tab(o.value).tabIndex)).toEqual([0, -1, -1])
    tab('week').click()
    expect(value()).toBe('week')
    expect(OPTIONS.map((o) => tab(o.value).tabIndex)).toEqual([-1, 0, -1])
  })

  it('submits the value under name with a form', async () => {
    const page = await mount(() => (
      <form>
        <GlassTabs {...base} defaultValue="week" name="range" />
      </form>
    ))
    const form = must(page.querySelector('form'))
    expect(new FormData(form).get('range')).toBe('week')
    tab('month').click()
    expect(new FormData(form).get('range')).toBe('month')
  })

  it('takes other options, none too, and keeps the button and the focus of a tab that stays', async () => {
    const [options, setOptions] = createSignal(OPTIONS)
    const page = await mount(() => <GlassTabs {...base} options={options()} name="range" />)
    const day = tab('day')
    day.focus()
    setOptions([{ value: 'day', label: 'day!' }, { value: 'month' }, { value: 'year', label: 'Year' }])
    expect(tab('day')).toBe(day)
    expect(day.textContent).toBe('day!')
    expect(document.activeElement).toBe(day)
    await userEvent.keyboard('{End}')
    expect(selected()).toBe('year')
    setOptions([])
    expect(page.querySelectorAll('[role=tab]')).toHaveLength(0)
    // What the glass package put beside the tabs stays.
    expect(page.querySelector('input[name=range]')).not.toBeNull()
  })

  it('makes an icon and a label given as elements once', async () => {
    const made = vi.fn<() => void>()
    const Icon = () => {
      made()
      return <svg data-icon="" />
    }
    await mount(() => (
      <GlassTabs
        {...base}
        options={[
          { value: 'day', icon: <Icon />, label: <b>Day</b> },
          { value: 'week', label: 'Week' },
        ]}
      />
    ))
    expect(tab('day').querySelector('svg + b')?.textContent).toBe('Day')
    tab('week').click()
    expect(selected()).toBe('week')
    expect(made).toHaveBeenCalledTimes(1)
  })

  // The lens is out only while it travels or is pressed: at rest the tabs are on the css tier, with an empty canvas. A
  // press held on the selected tab keeps it out for as long as the machine takes to draw it; a travel may end first.
  it('draws its lens on the webgl2 tier while a tab is held, and takes it off when it unmounts', async () => {
    await mount(() => <GlassTabs {...base} tier="webgl2" />)
    const list = must(document.querySelector<HTMLElement>('[data-glass-tabs]'))
    expect(list.dataset['glassTier']).toBe('css')
    const box = tab('day').getBoundingClientRect()
    const [clientX, clientY] = [box.x + box.width / 2, box.y + box.height / 2]
    // Pressed until it is taken: the tabs answer no press before the page has said they are on the screen, and once one
    // is held another changes nothing.
    const held = (): string | undefined => {
      tab('day').dispatchEvent(new PointerEvent('pointerdown', { clientX, clientY, pointerId: 1, bubbles: true }))
      return list.dataset['glassTier']
    }
    await expect.poll(held, { timeout: 15_000 }).toBe('webgl2')
    unmount()
    expect(list.dataset['glassTier']).toBeUndefined()
    expect(list.querySelector('canvas')).toBeNull()
  }, 20_000)

  it('a panel outside tabs is an error, said plainly', async () => {
    await expect(mount(() => <GlassTabPanel value="day" />)).rejects.toThrow('inside a GlassTabs')
  })
})
