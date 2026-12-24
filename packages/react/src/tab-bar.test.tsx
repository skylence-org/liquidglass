import { useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassTabBar, GlassTabBarPanel, type GlassTabBarItem } from './tab-bar.tsx'
import { frames } from './test-helpers.ts'

const STYLES = new URL('../../core/glass.css', import.meta.url).href

beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = STYLES
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

let root: Root | null = null
let host: HTMLElement | null = null

async function render(node: ReactNode): Promise<HTMLElement> {
  host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:100px;top:100px'
  document.body.append(host)
  const mounted = createRoot(host)
  root = mounted
  flushSync(() => {
    mounted.render(node)
  })
  await frames()
  return host
}

/**
 * Takes the bar off the page, and leaves the mouse where the clicks here put it no longer: the files after
 * this one run in the same page, so glass they draw under it would take a hover nobody made. It waits in the
 * page's top left corner, in the body's margin, where no test draws anything that answers the pointer.
 */
afterEach(async () => {
  root?.unmount()
  root = null
  host?.remove()
  host = null
  const corner = document.createElement('div')
  corner.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;z-index:2147483647'
  document.body.append(corner)
  await userEvent.hover(corner)
  corner.remove()
})

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`no ${what}`)
  return value
}

const icon = <svg viewBox="0 0 24 24" />
const ITEMS: GlassTabBarItem[] = [
  { value: 'home', label: 'Home', icon },
  { value: 'search', label: 'Search', icon },
  { value: 'inbox', label: 'Inbox', icon },
]
const tab = (value: string): HTMLElement =>
  must(host?.querySelector<HTMLElement>(`[role=tab][data-value="${value}"]`), `tab ${value}`)
const bar = (): HTMLElement => must(host?.querySelector<HTMLElement>('[data-glass-tab-bar]'), 'bar')
const selected = (): string | null =>
  host?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.dataset['value'] ?? null

function press(type: string, on: Element, x: number, y: number): void {
  const init = { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: x, clientY: y }
  on.dispatchEvent(new PointerEvent(type, init))
}
const centre = (value: string): [number, number] => {
  const { left, top, width, height } = tab(value).getBoundingClientRect()
  return [left + width / 2, top + height / 2]
}

/** A page that owns the value, and refuses one of the tabs. */
function Page({ heard }: { heard: (value: string) => void }): ReactNode {
  const [value, setValue] = useState('home')
  return (
    <GlassTabBar
      aria-label="Sections"
      items={ITEMS}
      value={value}
      onValueChange={(next) => {
        heard(next)
        setValue(next === 'inbox' ? value : next)
      }}
    />
  )
}

/** A bar over a canvas it bends. */
function Over({ heard }: { heard?: (value: string) => void }): ReactNode {
  const canvas = useRef<HTMLCanvasElement>(null)
  return (
    <>
      <canvas ref={canvas} width={400} height={200} style={{ position: 'absolute', left: -20, top: -60 }} />
      <GlassTabBar aria-label="Sections" items={ITEMS} backdrop={canvas} onValueChange={heard} />
    </>
  )
}

describe('GlassTabBar', () => {
  it('renders the bar, its tabs and the panels before it on the server too', () => {
    const html = renderToString(
      <GlassTabBar aria-label="Sections" items={ITEMS} defaultValue="search">
        <GlassTabBarPanel value="home">Homes</GlassTabBarPanel>
        <GlassTabBarPanel value="search">Searches</GlassTabBarPanel>
      </GlassTabBar>,
    )
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const list = must(doc.querySelector('[role=tablist]'), 'tab list')
    expect(list.getAttribute('aria-orientation')).toBe('horizontal')
    expect(
      [...doc.querySelectorAll('[role=tab]')].map((t) => [t.getAttribute('aria-selected'), t.getAttribute('tabindex')]),
    ).toEqual([
      ['false', '-1'],
      ['true', '0'],
      ['false', '-1'],
    ])
    const panels = [...doc.querySelectorAll('[role=tabpanel]')]
    expect(panels.map((p) => p.hasAttribute('hidden'))).toEqual([true, false])
    expect(panels[1]?.compareDocumentPosition(list)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('selects the first tab that is not disabled, and ties the tabs to their panels', async () => {
    await render(
      <GlassTabBar aria-label="Sections" items={[{ ...ITEMS[0]!, disabled: true }, ...ITEMS.slice(1)]}>
        <GlassTabBarPanel value="search">Searches</GlassTabBarPanel>
        <GlassTabBarPanel value="inbox">Mail</GlassTabBarPanel>
      </GlassTabBar>,
    )
    expect(selected()).toBe('search')
    const panel = host?.querySelector('[role=tabpanel]:not([hidden])')
    expect(panel?.textContent).toBe('Searches')
    expect(panel?.getAttribute('aria-labelledby')).toBe(tab('search').id)
    expect(tab('search').getAttribute('aria-controls')).toBe(panel?.id)
  })

  it('without a backdrop glass.css draws it: a click selects, once, and the panel follows', async () => {
    const heard = vi.fn<(value: string) => void>()
    await render(
      <GlassTabBar aria-label="Sections" items={ITEMS} onValueChange={heard}>
        <GlassTabBarPanel value="home">Homes</GlassTabBarPanel>
        <GlassTabBarPanel value="inbox">Mail</GlassTabBarPanel>
      </GlassTabBar>,
    )
    expect(bar().dataset['glassTier']).toBe('css')
    expect(bar().offsetHeight).toBe(62)
    await userEvent.click(tab('inbox'))
    expect(selected()).toBe('inbox')
    expect(heard).toHaveBeenCalledExactlyOnceWith('inbox')
    expect(host?.querySelector('[role=tabpanel]:not([hidden])')?.textContent).toBe('Mail')
  })

  it('moves with the arrow keys, Home and End, and skips a disabled tab', async () => {
    await render(<GlassTabBar aria-label="Sections" items={[ITEMS[0]!, { ...ITEMS[1]!, disabled: true }, ITEMS[2]!]} />)
    tab('home').focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(selected()).toBe('inbox')
    expect(document.activeElement).toBe(tab('inbox'))
    await userEvent.keyboard('{Home}')
    expect(selected()).toBe('home')
  })

  it('controlled: a choice is reported, and nothing moves until the value does', async () => {
    const heard = vi.fn<(value: string) => void>()
    await render(<Page heard={heard} />)
    await userEvent.click(tab('search'))
    expect(selected()).toBe('search')
    await userEvent.click(tab('inbox'))
    expect(heard.mock.calls).toEqual([['search'], ['inbox']])
    expect(selected()).toBe('search')
  })

  it('submits the value under name with a form, and is no form control of its own', async () => {
    await render(
      <form>
        <GlassTabBar aria-label="Sections" items={ITEMS} name="section" />
      </form>,
    )
    const form = must(host?.querySelector('form'), 'form')
    const submitted = vi.fn<(event: Event) => void>()
    form.addEventListener('submit', submitted)
    await userEvent.click(tab('search'))
    expect(new FormData(form).get('section')).toBe('search')
    expect(submitted).not.toHaveBeenCalled()
  })

  it('over a canvas a press lifts the lens, and a drag chooses the tab it is let go over', async () => {
    const heard = vi.fn<(value: string) => void>()
    await render(<Over heard={heard} />)
    await expect.poll(() => bar().dataset['glassTier']).toBe('webgl2')
    const [x, y] = centre('home')
    const [to] = centre('inbox')
    // (On the first frames the renderer may still be setting up, and a bar that is not drawn has no lens.)
    await expect
      .poll(() => {
        press('pointerdown', tab('home'), x, y)
        press('pointermove', tab('home'), x + 1, y)
        return Object.hasOwn(bar().dataset, 'glassSliding')
      })
      .toBe(true)
    await expect.poll(() => Object.hasOwn(bar().dataset, 'glassMoving')).toBe(true)
    press('pointermove', tab('home'), to, y)
    expect(selected()).toBe('home')
    press('pointerup', tab('inbox'), to, y)
    expect(heard).toHaveBeenCalledExactlyOnceWith('inbox')
    await expect.poll(() => selected()).toBe('inbox')
    await expect.poll(() => Object.hasOwn(bar().dataset, 'glassSliding')).toBe(false)
  })

  it('takes its marks and its canvases with it when it leaves the page', async () => {
    const page = await render(<Over />)
    await expect.poll(() => bar().dataset['glassTier']).toBe('webgl2')
    const kept = bar()
    root?.render(null)
    await frames(2)
    expect(page.querySelector('[data-glass-tab-bar]')).toBeNull()
    expect(kept.querySelector('[data-glass-lens], [data-glass-pill], [data-glass-canvas]')).toBeNull()
  })

  it('a panel outside a bar is an error, said plainly', () => {
    expect(() => renderToString(<GlassTabBarPanel value="home">x</GlassTabBarPanel>)).toThrow('inside a GlassTabBar')
  })
})
