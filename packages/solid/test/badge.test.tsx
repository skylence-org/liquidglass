import { createSignal } from 'solid-js'
import { createStore } from 'solid-js/store'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassBadge, type GlassBadgeProps } from '../src/index.ts'
import { cleanup, loadGlassCss, mount, must, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
})
afterEach(cleanup)

const badge = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-badge]'))
const text = (): string | null => badge().querySelector('[data-glass-badge-text]')?.textContent ?? null
const units = (): (string | null)[] =>
  [...badge().querySelectorAll('[data-glass-badge-unit]')].map((unit) => unit.textContent)

describe('GlassBadge', () => {
  it('draws its glass on the webgl2 tier once it can, and takes it off when it unmounts', async () => {
    const page = await mount(() => <GlassBadge>New</GlassBadge>)
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    const element = badge()
    unmount()
    expect(page.innerHTML).toBe('')
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('keeps the same glass through a change of count, and makes another for another tier', async () => {
    const [props, setProps] = createStore<GlassBadgeProps>({ count: 120 })
    await mount(() => <GlassBadge {...props} />)
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    expect(text()).toBe('99+')
    const canvas = badge().querySelector('canvas[data-glass-canvas]')
    setProps({ count: 12, max: 9 })
    expect(text()).toBe('9+')
    expect(badge().querySelector('canvas[data-glass-canvas]')).toBe(canvas)
    setProps({ tier: 'css' })
    expect(badge().dataset['glassTier']).toBe('css')
    expect(badge().querySelector('canvas[data-glass-canvas]')).toBeNull()
    expect(badge().querySelectorAll('[data-glass-badge-text]')).toHaveLength(1)
  })

  it('is hidden at zero and back with a count, role and name following the props', async () => {
    const [props, setProps] = createStore<GlassBadgeProps>({ count: 0, hideZero: true, tier: 'css' })
    await mount(() => <GlassBadge {...props} />)
    expect(badge().hidden).toBe(true)
    setProps({ count: 3, announce: true, 'aria-label': '3 unread' })
    expect(badge().hidden).toBe(false)
    expect(badge().getAttribute('role')).toBe('status')
    expect(badge().getAttribute('aria-label')).toBe('3 unread')
    setProps({ announce: undefined, 'aria-label': undefined })
    expect(badge().getAttribute('role')).toBeNull()
    expect(badge().getAttribute('aria-label')).toBeNull()
  })

  it('takes its label from its content, in parts too, and flows with a new one', async () => {
    const [count, setCount] = createSignal(3)
    await mount(() => <GlassBadge tier="css">{count()} new</GlassBadge>)
    expect(text()).toBe('3 new')
    expect(units().length).toBeGreaterThan(1)
    setCount(4)
    expect(text()).toBe('4 new')
    expect(units().every((unit) => unit?.includes('4 new') === true)).toBe(true)
  })
})
