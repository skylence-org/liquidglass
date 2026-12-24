import { createSignal } from 'solid-js'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassTabBar, GlassTabBarPanel, type GlassTabBarItem } from '../src/index.ts'
import { cleanup, loadGlassCss, mount, must, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
})
afterEach(cleanup)

const ITEMS: GlassTabBarItem[] = [
  { value: 'home', label: 'Home', icon: 'i' },
  { value: 'search', label: 'Search', icon: 'i' },
  { value: 'inbox', label: 'Inbox', icon: 'i' },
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
    await mount(() => (
      <GlassTabBar {...base} onValueChange={heard}>
        <GlassTabBarPanel value="home">Homes</GlassTabBarPanel>
        <GlassTabBarPanel value="inbox">Mail</GlassTabBarPanel>
      </GlassTabBar>
    ))
    expect(selected()).toBe('home')
    expect(panel().textContent).toBe('Homes')
    expect(panel().compareDocumentPosition(bar())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    tab('inbox').click()
    expect(selected()).toBe('inbox')
    expect(heard).toHaveBeenCalledExactlyOnceWith('inbox')
    expect(panel().textContent).toBe('Mail')
    expect(panel().getAttribute('aria-labelledby')).toBe(tab('inbox').id)
    expect(tab('inbox').getAttribute('aria-controls')).toBe(panel().id)
  })

  it('moves with the arrow keys and Home, and skips a disabled tab', async () => {
    const items = ITEMS.map(({ value, label, icon }) => ({ value, label, icon, disabled: value === 'search' }))
    await mount(() => <GlassTabBar {...base} items={items} />)
    tab('home').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(selected()).toBe('inbox')
    expect(document.activeElement).toBe(tab('inbox'))
    await userEvent.keyboard('{Home}')
    expect(selected()).toBe('home')
  })

  it('controlled: a choice is reported and nothing moves until the value does, which is not reported', async () => {
    const heard = vi.fn<(value: string) => void>()
    const [value, setValue] = createSignal('home')
    await mount(() => <GlassTabBar {...base} value={value()} onValueChange={heard} />)
    tab('search').click()
    expect(heard.mock.calls).toEqual([['search']])
    expect(selected()).toBe('home')
    setValue('inbox')
    expect(selected()).toBe('inbox')
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('makes an icon given as an element once', async () => {
    const made = vi.fn<() => void>()
    const Icon = () => {
      made()
      return <svg data-icon="" />
    }
    await mount(() => (
      <GlassTabBar
        {...base}
        items={[
          { value: 'home', icon: <Icon />, label: <b>Home</b> },
          { value: 'search', icon: 'i', label: 'Search' },
        ]}
      />
    ))
    expect(tab('home').querySelector('[data-glass-icon] > svg')).not.toBeNull()
    expect(tab('home').querySelector('[data-glass-label] > b')?.textContent).toBe('Home')
    tab('search').click()
    expect(selected()).toBe('search')
    expect(made).toHaveBeenCalledTimes(1)
  })

  it('over a backdrop it draws its glass, and takes it off when it unmounts', async () => {
    const [canvas, setCanvas] = createSignal<HTMLCanvasElement | null>(null)
    await mount(() => (
      <>
        <canvas
          ref={(node) => void setCanvas(node)}
          width={400}
          height={200}
          style={{ position: 'absolute', left: '0', top: '0' }}
        />
        <GlassTabBar {...base} backdrop={canvas} />
      </>
    ))
    // (The first draw waits for the machine: a software GPU takes seconds over it.)
    await expect.poll(() => bar().dataset['glassTier'], { timeout: 15_000 }).toBe('webgl2')
    const list = bar()
    unmount()
    expect(list.dataset['glassTier']).toBeUndefined()
    expect(list.querySelector('canvas, [data-glass-pill]')).toBeNull()
  }, 20_000)

  it('a panel outside a bar is an error, said plainly', async () => {
    await expect(mount(() => <GlassTabBarPanel value="home" />)).rejects.toThrow('inside a GlassTabBar')
  })
})
