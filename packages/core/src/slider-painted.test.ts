import { describe, expect, it } from 'vite-plus/test'

import { MARGIN, TRACK } from './slider-lens.ts'
import { changedOf, Painted } from './slider-painted.ts'

// A track 300 CSS px long and 32 tall: a design unit is a CSS px.
const LENGTH = 300
const onTrack = (x: number): number => x - MARGIN.x

describe('what a slider paints of its track', () => {
  it('is the end of the fill, from where it was to where it is, with its round cap', () => {
    const part = changedOf(1, LENGTH, 0.5, 0.6)
    expect(onTrack(part.x)).toBe(150 - TRACK - 1)
    expect(onTrack(part.x + part.width)).toBe(180 + 1)
    expect(changedOf(1, LENGTH, 0.6, 0.5)).toEqual(part)
    expect(part.y).toBe(MARGIN.top - TRACK / 2 - 1)
    expect(part.height).toBe(TRACK + 2)
  })

  it('holds the whole of the shortest fill, a disc, where the fill comes in', () => {
    const part = changedOf(1, LENGTH, 0, 0.01)
    expect(onTrack(part.x)).toBeLessThanOrEqual(0)
    expect(onTrack(part.x + part.width)).toBeGreaterThanOrEqual(TRACK)
  })

  it('is all of it at first, for other colours or sizes, and after a draw that failed', () => {
    const painted = new Painted()
    expect(painted.next(0.5, 'grey', true, 1, LENGTH)).toEqual({ repaint: true, part: undefined })
    painted.shows(0.5, 'grey')
    expect(painted.next(0.5, 'grey', true, 1, LENGTH).repaint).toBe(false)
    expect(painted.next(0.6, 'grey', false, 1, LENGTH).repaint).toBe(false)
    expect(painted.next(0.6, 'grey', true, 1, LENGTH)).toEqual({ repaint: true, part: changedOf(1, LENGTH, 0.5, 0.6) })
    expect(painted.next(0.5, 'red', true, 1, LENGTH)).toEqual({ repaint: true, part: undefined })
    painted.shows(0.5, '')
    expect(painted.next(0.5, 'grey', true, 1, LENGTH)).toEqual({ repaint: true, part: undefined })
  })
})
