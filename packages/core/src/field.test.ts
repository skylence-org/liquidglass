import { describe, expect, it } from 'vite-plus/test'

import { FieldDriver } from './field.ts'
import { FieldGlass } from './field-look.ts'

/** A host as FieldDriver reads it: its size, no droplets, not apart, and a search height to grow to if given (px). */
const host = (height: number, goal = ''): HTMLElement =>
  ({
    offsetWidth: 320,
    offsetHeight: height,
    children: [],
    dataset: {},
    style: { getPropertyValue: () => goal, height: '' },
    querySelectorAll: () => [],
    dispatchEvent: () => true,
  }) as unknown as HTMLElement

describe('FieldDriver', () => {
  it('takes the height it is shaded for from the first frame the host has one, not from a hidden one', () => {
    const glass = new FieldGlass(undefined, undefined, undefined)
    const driver = new FieldDriver(glass)
    // First frame while the host is hidden (display: none, a closed panel): no height yet.
    driver.step(host(0), 0.016, false)
    driver.step(host(48), 0.016, false)
    expect(glass.restHeight).toBe(48)
  })

  it('does not take the height of a hidden search host as its rest when it is given a height to grow to', () => {
    const glass = new FieldGlass(undefined, undefined, undefined)
    const driver = new FieldDriver(glass)
    // A search host (--glass-search-height) that starts hidden, as a closed panel's would.
    driver.step(host(0, '48'), 0.016, false)
    driver.step(host(48, '48'), 0.016, false)
    expect(glass.restHeight).toBe(48)
  })
})
