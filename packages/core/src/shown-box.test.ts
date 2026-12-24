import { describe, expect, it } from 'vite-plus/test'

import { boxOf } from './shown-box.ts'

const body = { cx: 100, cy: 50, hx: 20, hy: 20, soft: 0, offset: 0 }

describe('the part of a canvas that shows its glass', () => {
  it('is the body, and 3 device px round it', () => {
    expect(boxOf(body, 2, 800, 200)).toEqual({ x: 157, y: 57, width: 86, height: 86 })
  })

  it('takes in the shadow: beside the body, and further below it than above', () => {
    // 20 and 30 px beside, 20 and 14 above, 20 and 46 below: the body's half size, and what the shadow adds.
    expect(boxOf({ ...body, soft: 20, offset: 10 }, 1, 800, 200)).toEqual({ x: 47, y: 13, width: 106, height: 106 })
  })

  it('ends at the edges of the canvas', () => {
    expect(boxOf({ ...body, cx: 10 }, 1, 120, 60)).toEqual({ x: 0, y: 27, width: 33, height: 33 })
  })
})
