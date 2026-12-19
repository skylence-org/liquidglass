import { describe, expect, it } from 'vite-plus/test'

import { toastCentre } from './toast-gather.ts'

const region = { left: 100, top: 16, bottom: 316, width: 360 }

describe('toastCentre', () => {
  it('is the middle of the newest toast at the top: its height down from the stack, plus the shift', () => {
    expect(toastCentre(region, 'top', 64, 0)).toEqual({ x: 280, y: 48 })
    expect(toastCentre(region, 'top', 64, 40)).toEqual({ x: 280, y: 88 })
  })

  it('is the middle of the newest toast at the bottom: its height up from the stack, less the shift', () => {
    expect(toastCentre(region, 'bottom', 64, 0)).toEqual({ x: 280, y: 284 })
    expect(toastCentre(region, 'bottom', 64, 40)).toEqual({ x: 280, y: 244 })
  })
})
