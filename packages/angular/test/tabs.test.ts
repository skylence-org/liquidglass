import { signal } from '@angular/core'
import { GlassTabPanel, GlassTabs, type GlassTabOption } from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)

const OPTIONS: GlassTabOption[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
]
const tab = (value: string): HTMLElement =>
  must(document.querySelector<HTMLElement>(`[role=tab][data-value="${value}"]`))
const panel = (): HTMLElement => must(document.querySelector<HTMLElement>('[role=tabpanel]:not([hidden])'))
const selected = (): string | null =>
  document.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.dataset['value'] ?? null

/** Tabs of the three options, with these inputs too. */
const tabs = (inputs: string, fields: Record<string, unknown> = {}): ReturnType<typeof render> =>
  render(
    `<div lgGlassTabs aria-label="Range" ${inputs.includes('tier=') ? '' : 'tier="css"'} [options]="options" ${inputs}></div>`,
    [GlassTabs],
    { options: OPTIONS, ...fields },
  )

describe('GlassTabs', () => {
  it('uncontrolled: a click selects and says so once; the panel follows, and the tab names it', async () => {
    const heard = vi.fn<(value: string) => void>()
    const fixture = await render(
      `<div lgGlassTabs #range tier="css" aria-label="Range" [options]="options" (valueChange)="heard($event)"></div>
        <div lgGlassTabPanel [tabs]="range" value="day">Days</div>
        <div lgGlassTabPanel [tabs]="range" value="month">Months</div>`,
      [GlassTabs, GlassTabPanel],
      { options: OPTIONS, heard },
    )
    expect(selected()).toBe('day')
    expect(panel().textContent).toBe('Days')
    tab('month').click()
    await fixture.whenStable()
    expect(selected()).toBe('month')
    expect(heard).toHaveBeenCalledExactlyOnceWith('month')
    expect(panel().textContent).toBe('Months')
    expect(panel().getAttribute('aria-labelledby')).toBe(tab('month').id)
    expect(tab('month').getAttribute('aria-controls')).toBe(panel().id)
  })

  it('moves with the arrow keys and Home, and skips a disabled tab', async () => {
    const options = OPTIONS.map(({ value, label }) => ({ value, label, disabled: value === 'week' }))
    const fixture = await tabs('', { options })
    tab('day').focus()
    await userEvent.keyboard('{ArrowRight}')
    await fixture.whenStable()
    expect(selected()).toBe('month')
    expect(document.activeElement).toBe(tab('month'))
    await userEvent.keyboard('{Home}')
    await fixture.whenStable()
    expect(selected()).toBe('day')
  })

  it('a column is vertical by itself: the keys and the attribute, and the markup says neither', async () => {
    const fixture = await tabs('style="flex-direction:column"')
    const list = must(document.querySelector<HTMLElement>('[data-glass-tabs]'))
    expect(list.getAttribute('aria-orientation')).toBe('vertical')
    // (glass.css lays a list of this mark out as a column: the tabs would never turn back.)
    expect(Object.hasOwn(list.dataset, 'orientation')).toBe(false)
    tab('day').focus()
    await userEvent.keyboard('{ArrowDown}')
    await fixture.whenStable()
    expect(selected()).toBe('week')
  })

  it('manual activation: arrows move focus, Enter selects', async () => {
    const fixture = await tabs('activation="manual"')
    tab('day').focus()
    await userEvent.keyboard('{ArrowRight}')
    await fixture.whenStable()
    expect(selected()).toBe('day')
    await userEvent.keyboard('{Enter}')
    await fixture.whenStable()
    expect(selected()).toBe('week')
  })

  it('controlled: a choice is reported and nothing moves until the value does, which is not reported', async () => {
    const heard = vi.fn<(value: string) => void>()
    const value = signal('day')
    const fixture = await tabs('[value]="value()" (valueChange)="heard($event)"', { value, heard })
    tab('week').click()
    await fixture.whenStable()
    expect(heard.mock.calls).toEqual([['week']])
    expect(selected()).toBe('day')
    value.set('month')
    await fixture.whenStable()
    expect(selected()).toBe('month')
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('controlled with [(value)]; null selects none, and the first tab is the one tab stop', async () => {
    const value = signal<string | null>(null)
    const fixture = await tabs('[(value)]="value"', { value })
    expect(selected()).toBeNull()
    expect(OPTIONS.map((o) => tab(o.value).tabIndex)).toEqual([0, -1, -1])
    tab('week').click()
    await fixture.whenStable()
    expect(value()).toBe('week')
    expect(OPTIONS.map((o) => tab(o.value).tabIndex)).toEqual([-1, 0, -1])
  })

  it('submits the value under name with a form', async () => {
    const fixture = await render(
      '<form><div lgGlassTabs tier="css" [options]="options" defaultValue="week" name="range"></div></form>',
      [GlassTabs],
      { options: OPTIONS },
    )
    const form = must(document.querySelector('form'))
    expect(new FormData(form).get('range')).toBe('week')
    tab('month').click()
    await fixture.whenStable()
    expect(new FormData(form).get('range')).toBe('month')
  })

  it('takes other options, none too, and keeps the button and the focus of a tab that stays', async () => {
    const options = signal(OPTIONS)
    const fixture = await render(
      '<div lgGlassTabs aria-label="Range" tier="css" name="range" [options]="options()"></div>',
      [GlassTabs],
      { options },
    )
    const day = tab('day')
    day.focus()
    options.set([{ value: 'day', label: 'day!' }, { value: 'month' }, { value: 'year', label: 'Year' }])
    await fixture.whenStable()
    expect(tab('day')).toBe(day)
    expect(day.textContent).toBe('day!')
    expect(document.activeElement).toBe(day)
    await userEvent.keyboard('{End}')
    await fixture.whenStable()
    expect(selected()).toBe('year')
    options.set([])
    await fixture.whenStable()
    expect(document.querySelectorAll('[role=tab]')).toHaveLength(0)
    // What the glass package put beside the tabs stays.
    expect(document.querySelector('input[name=range]')).not.toBeNull()
  })

  // The lens is out only while it travels or is pressed: at rest the tabs are on the css tier, with an empty canvas. A
  // press held on the selected tab keeps it out for as long as the machine takes to draw it; a travel may end first.
  it('draws its lens on the webgl2 tier while a tab is held, and takes it off when it is destroyed', async () => {
    const fixture = await tabs('tier="webgl2"')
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
    fixture.destroy()
    expect(list.dataset['glassTier']).toBeUndefined()
    expect(list.querySelector('canvas')).toBeNull()
  }, 20_000)
})
