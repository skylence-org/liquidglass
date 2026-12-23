import { afterEach, beforeAll, describe, expect, it } from 'vite-plus/test'

import { GlassBadge } from '../src/index.ts'
import { cleanup, frames, must, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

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
    render(GlassBadge, { label: 'New' })
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    const element = badge()
    await cleanup()
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('keeps the same glass through a change of count, and makes another for another tier', async () => {
    const props = reactive<{ count: number; max?: number; tier?: 'css' }>({ count: 120 })
    render(GlassBadge, props)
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
    const props = reactive<{ count: number; hideZero: true; tier: 'css'; announce?: true; 'aria-label'?: string }>({
      count: 0,
      hideZero: true,
      tier: 'css',
    })
    render(GlassBadge, props)
    await frames()
    expect(badge().hidden).toBe(true)
    Object.assign(props, { count: 3, announce: true, 'aria-label': '3 unread' })
    await frames()
    expect(badge().hidden).toBe(false)
    expect(badge().getAttribute('role')).toBe('status')
    expect(badge().getAttribute('aria-label')).toBe('3 unread')
    delete props.announce
    delete props['aria-label']
    await frames()
    expect(badge().getAttribute('role')).toBeNull()
    expect(badge().getAttribute('aria-label')).toBeNull()
  })

  it('flows with a new label', async () => {
    const props = reactive({ tier: 'css' as const, label: 'New' })
    render(GlassBadge, props)
    await frames()
    expect(text()).toBe('New')
    expect(units().length).toBeGreaterThan(1)
    props.label = 'Beta'
    await frames()
    expect(text()).toBe('Beta')
    expect(units().every((unit) => unit?.includes('Beta') === true)).toBe(true)
  })
})
