import { signal } from '@angular/core'
import { GlassBadge } from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it } from 'vite-plus/test'

import { loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)

const badge = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-badge]'))
const text = (): string | null => badge().querySelector('[data-glass-badge-text]')?.textContent ?? null
const units = (): (string | null)[] =>
  [...badge().querySelectorAll('[data-glass-badge-unit]')].map((unit) => unit.textContent)

describe('GlassBadge', () => {
  it('draws its glass on the webgl2 tier once it can, and takes it off when it is destroyed', async () => {
    const fixture = await render('<span lgGlassBadge label="New"></span>', [GlassBadge])
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    const element = badge()
    fixture.destroy()
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('keeps the same glass through a change of count, and makes another for another tier', async () => {
    const count = signal(120)
    const max = signal(99)
    const tier = signal('webgl2')
    const fixture = await render(
      '<span lgGlassBadge [count]="count()" [max]="max()" [tier]="tier()"></span>',
      [GlassBadge],
      { count, max, tier },
    )
    await expect.poll(() => badge().dataset['glassTier']).toBe('webgl2')
    expect(text()).toBe('99+')
    const canvas = badge().querySelector('canvas[data-glass-canvas]')
    count.set(12)
    max.set(9)
    await fixture.whenStable()
    expect(text()).toBe('9+')
    expect(badge().querySelector('canvas[data-glass-canvas]')).toBe(canvas)
    tier.set('css')
    await fixture.whenStable()
    expect(badge().dataset['glassTier']).toBe('css')
    expect(badge().querySelector('canvas[data-glass-canvas]')).toBeNull()
    expect(badge().querySelectorAll('[data-glass-badge-text]')).toHaveLength(1)
    expect(text()).toBe('9+')
  })

  it('is hidden at zero and back with a count, role and name following the inputs', async () => {
    const count = signal(0)
    const announce = signal<boolean | undefined>(false)
    const name = signal<string | undefined>('No messages')
    const fixture = await render(
      '<span lgGlassBadge tier="css" hideZero [count]="count()" [announce]="announce()" [aria-label]="name()"></span>',
      [GlassBadge],
      { count, announce, name },
    )
    expect(badge().hidden).toBe(true)
    count.set(3)
    announce.set(true)
    name.set('3 unread')
    await fixture.whenStable()
    expect(badge().hidden).toBe(false)
    expect(badge().getAttribute('role')).toBe('status')
    expect(badge().getAttribute('aria-label')).toBe('3 unread')
    announce.set(undefined)
    name.set(undefined)
    await fixture.whenStable()
    expect(badge().getAttribute('role')).toBeNull()
    expect(badge().getAttribute('aria-label')).toBeNull()
  })

  it('flows with a new label', async () => {
    const label = signal('3 new')
    const fixture = await render('<span lgGlassBadge tier="css" [label]="label()"></span>', [GlassBadge], { label })
    expect(text()).toBe('3 new')
    expect(units().length).toBeGreaterThan(1)
    label.set('4 new')
    await fixture.whenStable()
    expect(text()).toBe('4 new')
    expect(units().every((unit) => unit?.includes('4 new') === true)).toBe(true)
  })
})
