import { describe, expect, it } from 'vite-plus/test'

import { FieldDriver } from './field.ts'
import { FieldGlass } from './field-look.ts'

/** A host as FieldDriver reads it: its size, no droplets, not apart. */
const host = (height: number): HTMLElement =>
  ({ offsetWidth: 320, offsetHeight: height, children: [], dataset: {} }) as unknown as HTMLElement

describe('FieldDriver', () => {
  it('takes the height it is shaded for from the first frame the host has one, not from a hidden one', () => {
    const glass = new FieldGlass(undefined, undefined, undefined)
    const driver = new FieldDriver(glass)
    // First frame while the host is hidden (display: none, a closed panel): no height yet.
    driver.step(host(0), 0.016, false)
    driver.step(host(48), 0.016, false)
    expect(glass.restHeight).toBe(48)
  })
})
