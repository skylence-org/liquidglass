import { describe, expect, it } from 'vite-plus/test'

import { dropletsFit, FieldHeight, SEARCH_HEIGHT } from './search.ts'

/** Frames of 16 ms until the height stops, or 600 of them: the height at each frame. */
function glide(tall: FieldHeight, goal: number, quick = false): number[] {
  const heights: number[] = []
  for (let i = 0; i < 600; i++) {
    const moving = tall.step(goal, 0.016, false, quick)
    heights.push(tall.height)
    if (!moving) break
  }
  return heights
}

describe('the height of the field', () => {
  it('rests where it is while its goal is its rest height', () => {
    const tall = new FieldHeight(SEARCH_HEIGHT)
    expect(tall.step(SEARCH_HEIGHT, 0.016, false, false)).toBe(false)
    expect(tall.height).toBe(SEARCH_HEIGHT)
  })

  it('grows into its results and lands on their height', () => {
    const tall = new FieldHeight(SEARCH_HEIGHT)
    const heights = glide(tall, 248)
    expect(heights.length).toBeGreaterThan(20)
    expect(heights.at(-1)).toBe(248)
    expect(heights[0]).toBeGreaterThan(SEARCH_HEIGHT)
  })

  it('shuts over its results and never thins to a line', () => {
    const tall = new FieldHeight(SEARCH_HEIGHT)
    glide(tall, 248)
    const heights = glide(tall, SEARCH_HEIGHT)
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(SEARCH_HEIGHT * 0.85)
    expect(heights.at(-1)).toBe(SEARCH_HEIGHT)
  })

  it('is quicker at the quick tempo', () => {
    const slow = glide(new FieldHeight(SEARCH_HEIGHT), 248).length
    const quick = glide(new FieldHeight(SEARCH_HEIGHT), 248, true).length
    expect(quick).toBeLessThan(slow / 2)
  })

  it('takes a new number of results at once, open and at rest', () => {
    const tall = new FieldHeight(SEARCH_HEIGHT)
    glide(tall, 248)
    expect(tall.step(200, 0.016, false, false)).toBe(false)
    expect(tall.height).toBe(200)
  })

  it('lands at once under reduced motion', () => {
    const tall = new FieldHeight(SEARCH_HEIGHT)
    expect(tall.step(248, 0.016, true, false)).toBe(false)
    expect(tall.height).toBe(248)
  })
})

describe('the droplets that fit', () => {
  it('takes as many as leave 120 px to type in, four at most, and no more than the layers', () => {
    expect(dropletsFit(320, 3)).toBe(3)
    expect(dropletsFit(320, 6)).toBe(3)
    expect(dropletsFit(600, 6)).toBe(4)
  })

  it('takes one droplet for none, and one layer for none', () => {
    expect(dropletsFit(240, 3)).toBe(2)
    expect(dropletsFit(170, 3)).toBe(0)
    expect(dropletsFit(600, 1)).toBe(0)
  })
})
