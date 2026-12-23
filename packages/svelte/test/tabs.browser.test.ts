import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassTabPanel, GlassTabs, type GlassTabOption } from '../src/index.ts'
import Inside from './fixtures/Inside.svelte'
import Tabs from './fixtures/Tabs.svelte'
import { cleanup, frames, must, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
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
    const page = render(Tabs, { ...base, onValueChange: heard })
    await frames()
    const panel = (): HTMLElement => must(page.querySelector<HTMLElement>('[role=tabpanel]:not([hidden])'))
    expect(selected()).toBe('day')
    expect(panel().textContent).toBe('Days')
    tab('month').click()
    await frames()
    expect(selected()).toBe('month')
    expect(heard).toHaveBeenCalledExactlyOnceWith('month')
    expect(panel().textContent).toBe('Months')
    expect(panel().getAttribute('aria-labelledby')).toBe(tab('month').id)
    expect(tab('month').getAttribute('aria-controls')).toBe(panel().id)
  })

  it('moves with the arrow keys and Home, and skips a disabled tab', async () => {
    const options = OPTIONS.map((o) => ({ ...o, disabled: o.value === 'week' }))
    render(GlassTabs, { ...base, options })
    await frames()
    tab('day').focus()
    await userEvent.keyboard('{ArrowRight}')
    await frames()
    expect(selected()).toBe('month')
    expect(document.activeElement).toBe(tab('month'))
    await userEvent.keyboard('{Home}')
    await frames()
    expect(selected()).toBe('day')
  })

  it('a column is vertical by itself: the keys and the attribute, and the markup says neither', async () => {
    render(GlassTabs, { ...base, style: 'flex-direction:column' })
    await frames()
    const list = must(document.querySelector<HTMLElement>('[data-glass-tabs]'))
    expect(list.getAttribute('aria-orientation')).toBe('vertical')
    // (glass.css lays a list of this mark out as a column: the tabs would never turn back.)
    expect(Object.hasOwn(list.dataset, 'orientation')).toBe(false)
    tab('day').focus()
    await userEvent.keyboard('{ArrowDown}')
    await frames()
    expect(selected()).toBe('week')
  })

  it('manual activation: arrows move focus, Enter selects', async () => {
    render(GlassTabs, { ...base, activation: 'manual' })
    await frames()
    tab('day').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(selected()).toBe('day')
    await userEvent.keyboard('{Enter}')
    await frames()
    expect(selected()).toBe('week')
  })

  it('bound to a function that refuses, a choice is reported and nothing moves until the value does', async () => {
    const heard = vi.fn<(value: string) => void>()
    const asked = vi.fn<(value: string | null | undefined) => void>()
    const owner = reactive({ value: 'day' })
    render(GlassTabs, {
      ...base,
      get value() {
        return owner.value
      },
      set value(next: string | null | undefined) {
        asked(next)
      },
      onValueChange: heard,
    })
    await frames()
    tab('week').click()
    await frames()
    expect(asked.mock.calls).toEqual([['week']])
    expect(heard.mock.calls).toEqual([['week']])
    expect(selected()).toBe('day')
    owner.value = 'month'
    await frames()
    expect(selected()).toBe('month')
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('bound; null selects none, and the first tab is the one tab stop', async () => {
    const props = reactive<{ value: string | null }>({ value: null })
    render(GlassTabs, Object.assign(props, base))
    await frames()
    expect(selected()).toBeNull()
    expect(OPTIONS.map((o) => tab(o.value).tabIndex)).toEqual([0, -1, -1])
    tab('week').click()
    await frames()
    expect(props.value).toBe('week')
    expect(OPTIONS.map((o) => tab(o.value).tabIndex)).toEqual([-1, 0, -1])
  })

  it('submits the value under name with a form', async () => {
    const page = render(Inside, {
      tag: 'form',
      component: GlassTabs,
      props: { ...base, defaultValue: 'week', name: 'range' },
    })
    await frames()
    const form = must(page.querySelector('form'))
    expect(new FormData(form).get('range')).toBe('week')
    tab('month').click()
    await frames()
    expect(new FormData(form).get('range')).toBe('month')
  })

  it('writes a tab as its snippets say, and takes other options, none too', async () => {
    const props = reactive<{ options: GlassTabOption[]; name: string }>({ options: OPTIONS, name: 'range' })
    const page = render(Tabs, Object.assign(props, { tier: 'css' as const, withIcon: true, withLabel: true }))
    await frames()
    expect(tab('week').innerHTML.replaceAll(/<!--.*?-->/gu, '')).toBe('<svg data-icon="week"></svg><b>Week</b>')
    props.options = []
    await frames()
    expect(page.querySelectorAll('[role=tab]')).toHaveLength(0)
    // What the glass package put beside the tabs stays.
    expect(page.querySelector('input[name=range]')).not.toBeNull()
    props.options = [...OPTIONS, { value: 'year', label: 'Year' }]
    await frames()
    tab('day').focus()
    await userEvent.keyboard('{End}')
    await frames()
    expect(selected()).toBe('year')
  })

  // The lens is out only while it travels or is pressed: at rest the tabs are on the css tier, with an empty canvas. A
  // press held on the selected tab keeps it out for as long as the machine takes to draw it; a travel may end first.
  it('draws its lens on the webgl2 tier while a tab is held, and takes it off when it unmounts', async () => {
    render(GlassTabs, { ...base, tier: 'webgl2' })
    await frames()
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
    await cleanup()
    expect(list.dataset['glassTier']).toBeUndefined()
    expect(list.querySelector('canvas')).toBeNull()
  }, 20_000)

  it('a panel outside tabs is an error, said plainly', () => {
    expect(() => render(GlassTabPanel, { value: 'day' })).toThrow('inside a GlassTabs')
  })
})
