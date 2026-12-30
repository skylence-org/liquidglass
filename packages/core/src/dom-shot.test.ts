import { describe, expect, it } from 'vite-plus/test'

import { ahead, within } from './dom-shot.ts'

const region = { left: 100, top: 200, right: 300, bottom: 280 }

describe('the picture of a page that scrolls under its glass', () => {
  it('reaches further the way the glass goes over the page, and no further the other ways', () => {
    expect(ahead(region, { x: 0, y: 40 })).toEqual({ ...region, bottom: 280 + 512 })
    expect(ahead(region, { x: 0, y: -40 })).toEqual({ ...region, top: 200 - 512 })
    expect(ahead(region, { x: 40, y: 0 })).toEqual({ ...region, right: 300 + 512 })
  })

  it('is as large as the glass needs where the glass goes along with the page', () => {
    expect(ahead(region, { x: 0, y: 0 })).toEqual(region)
    expect(ahead(region, { x: 0.4, y: -0.4 })).toEqual(region)
  })

  it('holds the glass up to its very edge', () => {
    expect(within(region, region)).toBe(true)
    expect(within({ ...region, bottom: 281 }, region)).toBe(false)
  })
})
