import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from './dropdown-menu.tsx'
import { frames } from './test-helpers.ts'

beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

let root: Root | null = null
let host: HTMLElement | null = null

async function render(node: ReactNode): Promise<void> {
  host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:120px;top:200px'
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => {
    root?.render(node)
  })
  await frames(2)
  await Promise.all(document.getAnimations().map((animation) => animation.finished))
}

afterEach(() => {
  root?.unmount()
  host?.remove()
  root = null
  host = null
})

const get = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector)
  if (found === null) throw new Error(`nothing matches ${selector}`)
  return found
}

const menu = (over?: 'edge' | 'center', defaultOpen = true): ReactNode => (
  <GlassDropdownMenu defaultOpen={defaultOpen} {...(over === undefined ? {} : { over })}>
    <GlassDropdownMenuTrigger>Options</GlassDropdownMenuTrigger>
    <GlassDropdownMenuContent>
      <GlassDropdownMenuItem id="rename">Rename</GlassDropdownMenuItem>
      <GlassDropdownMenuSeparator />
      <GlassDropdownMenuItem id="delete" destructive>
        Delete
      </GlassDropdownMenuItem>
    </GlassDropdownMenuContent>
  </GlassDropdownMenu>
)

describe('GlassDropdownMenu', () => {
  it('is the menu centred on its button, 12 px below it', async () => {
    await render(menu())
    const popup = get('[data-glass-popup]')
    expect(popup.dataset['glassPopup']).toBe('dropdown-menu')
    const [t, c] = [get('[aria-haspopup="menu"]').getBoundingClientRect(), popup.getBoundingClientRect()]
    expect(c.x + c.width / 2).toBeCloseTo(t.x + t.width / 2, 0)
    expect(c.y).toBeCloseTo(t.y + t.height + 12, 0)
  })

  it('lies over the button with over="center": centred on it', async () => {
    await render(menu('center'))
    const [t, c] = [
      get('[aria-haspopup="menu"]').getBoundingClientRect(),
      get('[data-glass-popup]').getBoundingClientRect(),
    ]
    expect(c.x + c.width / 2).toBeCloseTo(t.x + t.width / 2, 0)
    expect(c.y + c.height / 2).toBeCloseTo(t.y + t.height / 2, 0)
  })

  it('chooses an item and closes, focus back on the button', async () => {
    await render(menu(undefined, false))
    get('[aria-haspopup="menu"]').focus()
    get('[aria-haspopup="menu"]').click()
    await frames(2)
    get('#rename').focus()
    get('#rename').click()
    await frames(2)
    expect(get('[data-glass-popup]').matches(':popover-open')).toBe(false)
    expect(document.activeElement).toBe(get('[aria-haspopup="menu"]'))
  })
})

const trigger = (): HTMLElement => get('[aria-haspopup="menu"]')

describe('GlassDropdownMenu trigger focus ring (#116, their #159)', () => {
  it('shows the keyboard its focus ring once the glass has drawn: an outline, which drawn glass does not hide', async () => {
    await render(
      <GlassDropdownMenu>
        <GlassDropdownMenuTrigger material="tinted" style={{ backgroundColor: '#3b82f6', color: '#fff' }}>
          Options
        </GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent>
          <GlassDropdownMenuItem>Rename</GlassDropdownMenuItem>
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>,
    )
    await expect.poll(() => trigger().dataset['glassTier']).toBe('webgl2')
    await userEvent.keyboard('{Tab}')
    expect(trigger().matches(':focus-visible')).toBe(true)
    const s = getComputedStyle(trigger())
    expect([s.outlineStyle, s.outlineWidth, s.outlineColor]).toEqual(['solid', '2px', 'rgb(50, 145, 255)'])
  })
})
