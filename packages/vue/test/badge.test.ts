import { h, reactive } from 'vue'
import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassBadge } from '../src/index.ts'
import { cleanup, frames, mount, must, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

const badge = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-badge]'))
const text = (): string | null => badge().querySelector('[data-glass-badge-text]')?.textContent ?? null
const units = (): (string | null)[] =>
  [...badge().querySelectorAll('[data-glass-badge-unit]')].map((unit) => unit.textContent)

describe('GlassBadge', () => {
  it('draws its glass on the webgl2 tier once it can, and takes it off when it unmounts', async () => {
    const page = await mount(() => h(GlassBadge, null, { default: () => 'New' }))
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    const element = badge()
    unmount()
    expect(page.innerHTML).toBe('')
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('keeps the same glass through a change of count, and makes another for another tier', async () => {
    const props = reactive<{ count: number; max?: number; tier?: 'css' }>({ count: 120 })
    await mount(() => h(GlassBadge, { ...props }))
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    expect(text()).toBe('99+')
    const canvas = badge().querySelector('canvas[data-glass-canvas]')
    props.count = 12
    props.max = 9
    await frames()
    expect(text()).toBe('9+')
    expect(badge().querySelector('canvas[data-glass-canvas]')).toBe(canvas)
    props.tier = 'css'
    await expect.poll(() => badge().dataset['glassTier']).toBe('css')
    expect(badge().querySelector('canvas[data-glass-canvas]')).toBeNull()
  })

  it('is hidden at zero and back with a count, role and name following the props', async () => {
    const props = reactive<Record<string, unknown>>({ count: 0, hideZero: true, tier: 'css' })
    await mount(() => h(GlassBadge, { ...props }))
    expect(badge().hidden).toBe(true)
    Object.assign(props, { count: 3, announce: true, 'aria-label': '3 unread' })
    await frames()
    expect(badge().hidden).toBe(false)
    expect(badge().getAttribute('role')).toBe('status')
    expect(badge().getAttribute('aria-label')).toBe('3 unread')
    delete props['announce']
    delete props['aria-label']
    await frames()
    expect(badge().getAttribute('role')).toBeNull()
    expect(badge().getAttribute('aria-label')).toBeNull()
  })

  it('takes its label from its content, and flows with a new one', async () => {
    const said = reactive({ label: 'New' })
    await mount(() => h(GlassBadge, { tier: 'css' }, { default: () => [' ', said.label, ' '] }))
    expect(text()).toBe('New')
    expect(units().length).toBeGreaterThan(1)
    said.label = 'Beta'
    await frames()
    expect(text()).toBe('Beta')
    expect(units().every((unit) => unit?.includes('Beta') === true)).toBe(true)
  })
})
