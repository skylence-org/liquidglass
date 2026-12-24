import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassTabBar, GlassTabBarPanel, type GlassTabBarItem } from '../src/index.ts'
import TabBar from './fixtures/TabBar.svelte'
import TabBarOver from './fixtures/TabBarOver.svelte'
import { cleanup, frames, must, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

const ITEMS: GlassTabBarItem[] = [
  { value: 'home', label: 'Home' },
  { value: 'search', label: 'Search' },
  { value: 'me', label: 'Me' },
]
const tab = (value: string): HTMLElement =>
  must(document.querySelector<HTMLElement>(`[role=tab][data-value="${value}"]`))
const bar = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-tab-bar]'))
const selected = (): string | null =>
  document.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.dataset['value'] ?? null
const panel = (): HTMLElement => must(document.querySelector<HTMLElement>('[role=tabpanel]:not([hidden])'))
const base = { 'aria-label': 'Sections', items: ITEMS } as const

describe('GlassTabBar', () => {
  it('uncontrolled: a click selects and says so once; the panel before the bar follows', async () => {
    const heard = vi.fn<(value: string) => void>()
    render(TabBar, { ...base, withPanels: true, onValueChange: heard })
    await frames()
    expect(selected()).toBe('home')
    expect(panel().textContent).toBe('Homes')
    expect(panel().compareDocumentPosition(bar())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    tab('me').click()
    await frames()
    expect(selected()).toBe('me')
    expect(heard).toHaveBeenCalledExactlyOnceWith('me')
    expect(panel().textContent).toBe('Mine')
    expect(panel().getAttribute('aria-labelledby')).toBe(tab('me').id)
    expect(tab('me').getAttribute('aria-controls')).toBe(panel().id)
    expect(tab('me').querySelector('[data-glass-icon] > [data-icon=me]')).not.toBeNull()
  })

  it('moves with the arrow keys and Home, and skips a disabled tab', async () => {
    const items = ITEMS.map(({ value, label }) => ({ value, label, disabled: value === 'search' }))
    render(GlassTabBar, { ...base, items })
    await frames()
    tab('home').focus()
    await userEvent.keyboard('{ArrowRight}')
    await frames()
    expect(selected()).toBe('me')
    expect(document.activeElement).toBe(tab('me'))
    await userEvent.keyboard('{Home}')
    await frames()
    expect(selected()).toBe('home')
  })

  it('bound to a function that refuses, a choice is reported and nothing moves until the value does', async () => {
    const heard = vi.fn<(value: string) => void>()
    const owner = reactive({ value: 'home' })
    render(GlassTabBar, {
      ...base,
      get value() {
        return owner.value
      },
      set value(_next: string | null | undefined) {},
      onValueChange: heard,
    })
    await frames()
    tab('search').click()
    await frames()
    expect(heard.mock.calls).toEqual([['search']])
    expect(selected()).toBe('home')
    owner.value = 'me'
    await frames()
    expect(selected()).toBe('me')
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('over a backdrop it draws its glass, and takes it off when it unmounts', async () => {
    render(TabBarOver, base)
    // (The first draw waits for the machine: a software GPU takes seconds over it.)
    await expect.poll(() => bar().dataset['glassTier'], { timeout: 15_000 }).toBe('webgl2')
    const list = bar()
    await cleanup()
    expect(list.dataset['glassTier']).toBeUndefined()
    expect(list.querySelector('canvas, [data-glass-pill]')).toBeNull()
  }, 20_000)

  it('a panel outside a bar is an error, said plainly', () => {
    expect(() => render(GlassTabBarPanel, { value: 'home' })).toThrow('inside a GlassTabBar')
  })
})
