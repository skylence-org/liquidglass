import { h, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassTabBar, GlassTabBarPanel, type GlassTabBarItem } from '../src/index.ts'
import { cleanup, frames, mount, must, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

const ITEMS: GlassTabBarItem[] = [
  { value: 'home', label: 'Home' },
  { value: 'search', label: 'Search' },
  { value: 'inbox', label: 'Inbox' },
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
    await mount(() =>
      h(
        GlassTabBar,
        { ...base, onValueChange: heard },
        {
          default: () => [
            h(GlassTabBarPanel, { value: 'home' }, { default: () => 'Homes' }),
            h(GlassTabBarPanel, { value: 'inbox' }, { default: () => 'Mail' }),
          ],
        },
      ),
    )
    expect(selected()).toBe('home')
    expect(panel().textContent).toBe('Homes')
    expect(panel().compareDocumentPosition(bar())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    tab('inbox').click()
    await frames()
    expect(selected()).toBe('inbox')
    expect(heard).toHaveBeenCalledExactlyOnceWith('inbox')
    expect(panel().textContent).toBe('Mail')
    expect(panel().getAttribute('aria-labelledby')).toBe(tab('inbox').id)
    expect(tab('inbox').getAttribute('aria-controls')).toBe(panel().id)
  })

  it('moves with the arrow keys and Home, and skips a disabled tab', async () => {
    const items = ITEMS.map(({ value, label }) => ({ value, label, disabled: value === 'search' }))
    await mount(() => h(GlassTabBar, { ...base, items }))
    tab('home').focus()
    await userEvent.keyboard('{ArrowRight}')
    await frames()
    expect(selected()).toBe('inbox')
    expect(document.activeElement).toBe(tab('inbox'))
    await userEvent.keyboard('{Home}')
    await frames()
    expect(selected()).toBe('home')
  })

  it('controlled: a choice is reported and nothing moves until the value does, which is not reported', async () => {
    const heard = vi.fn<(value: string) => void>()
    const value = ref('home')
    await mount(() => h(GlassTabBar, { ...base, value: value.value, onValueChange: heard }))
    tab('search').click()
    await frames()
    expect(heard.mock.calls).toEqual([['search']])
    expect(selected()).toBe('home')
    value.value = 'inbox'
    await frames()
    expect(selected()).toBe('inbox')
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('writes a tab as its slots say', async () => {
    await mount(() =>
      h(GlassTabBar, base, {
        icon: ({ item }: { item: GlassTabBarItem }) => h('svg', { 'data-icon': item.value }),
        label: ({ item }: { item: GlassTabBarItem }) => h('b', item.label),
      }),
    )
    expect(tab('inbox').querySelector('[data-glass-icon] > [data-icon=inbox]')).not.toBeNull()
    expect(tab('inbox').querySelector('[data-glass-label] > b')?.textContent).toBe('Inbox')
  })

  it('over a backdrop it draws its glass, and takes it off when it unmounts', async () => {
    const canvas = ref<HTMLCanvasElement | null>(null)
    await mount(() => [
      h('canvas', { ref: canvas, width: 400, height: 200, style: 'position:absolute;left:0;top:0' }),
      h(GlassTabBar, { ...base, backdrop: canvas }),
    ])
    // (The first draw waits for the machine: a software GPU takes seconds over it.)
    await expect.poll(() => bar().dataset['glassTier'], { timeout: 15_000 }).toBe('webgl2')
    const list = bar()
    unmount()
    expect(list.dataset['glassTier']).toBeUndefined()
    expect(list.querySelector('canvas, [data-glass-pill]')).toBeNull()
  }, 20_000)

  it('a panel outside a bar is an error, said plainly', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(renderToString(h(GlassTabBarPanel, { value: 'home' }))).rejects.toThrow('inside a GlassTabBar')
    warned.mockRestore()
  })
})
