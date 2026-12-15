import { describe, expect, it } from 'vite-plus/test'

import { contentRect, parsePosition, textureWindow } from './mapping.ts'

const box = { x: 100, y: 50, width: 200, height: 200 }
const wide = { width: 800, height: 400 }

describe('contentRect', () => {
  it('fills the box by default', () => {
    expect(contentRect(box, wide, 'fill', '50% 50%')).toEqual(box)
  })

  it('covers the box, centred', () => {
    expect(contentRect(box, wide, 'cover', '50% 50%')).toEqual({ x: 0, y: 50, width: 400, height: 200 })
  })

  it('covers the box with an off-centre position', () => {
    // 200 px of free space to the left (negative); 25% of it.
    expect(contentRect(box, wide, 'cover', '25% 50%')).toEqual({ x: 50, y: 50, width: 400, height: 200 })
    expect(contentRect(box, wide, 'cover', 'right top')).toEqual({ x: -100, y: 50, width: 400, height: 200 })
  })

  it('contains the content, letterboxed', () => {
    expect(contentRect(box, wide, 'contain', '50% 50%')).toEqual({ x: 100, y: 100, width: 200, height: 100 })
  })

  it('keeps the natural size with none, and only shrinks with scale-down', () => {
    expect(contentRect(box, { width: 100, height: 50 }, 'none', '0px 0px')).toEqual({
      x: 100,
      y: 50,
      width: 100,
      height: 50,
    })
    expect(contentRect(box, { width: 100, height: 50 }, 'scale-down', '0px 0px')).toEqual({
      x: 100,
      y: 50,
      width: 100,
      height: 50,
    })
    expect(contentRect(box, wide, 'scale-down', '0px 0px')).toEqual({ x: 100, y: 50, width: 200, height: 100 })
  })

  it('falls back to the box before the content has a size', () => {
    expect(contentRect(box, { width: 0, height: 0 }, 'cover', '50% 50%')).toEqual(box)
  })
})

describe('parsePosition', () => {
  it('reads pixels, percentages and keywords', () => {
    expect(parsePosition('10px 20px', 100, 100)).toEqual([10, 20])
    expect(parsePosition('25% 75%', 100, 40)).toEqual([25, 30])
    expect(parsePosition('left bottom', 100, 40)).toEqual([0, 40])
    expect(parsePosition('center', 100, 40)).toEqual([50, 20])
  })
})

describe('textureWindow', () => {
  it('places the glass in texture coordinates of the content', () => {
    const content = { x: 0, y: 50, width: 400, height: 200 }
    expect(textureWindow({ x: 100, y: 100, width: 100, height: 50 }, content)).toEqual({
      x: 0.25,
      y: 0.25,
      width: 0.25,
      height: 0.25,
    })
  })

  it('goes outside 0 to 1 where the glass passes the edge', () => {
    const window = textureWindow({ x: -50, y: 50, width: 100, height: 100 }, { x: 0, y: 50, width: 400, height: 200 })
    expect(window.x).toBeLessThan(0)
  })
})
