import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { GAP, HEAD, PEEK, PausableTimer, SHRINK, SWIPE, placeStack, swipeAxes, swipeResult } from './toast-model.ts'

describe('placeStack', () => {
  it('stands nothing for no toasts', () => {
    expect(placeStack([], false)).toEqual({ places: [], height: 0 })
    expect(placeStack([], true, HEAD)).toEqual({ places: [], height: 0 })
  })

  it('makes a pile of toasts as tall as the newest, a little smaller and a little lower each', () => {
    const { places, height } = placeStack([60, 80, 100], false)
    expect(places.map((p) => p.height)).toEqual([60, 60, 60])
    expect(places.map((p) => p.shift)).toEqual([0, PEEK, 2 * PEEK])
    expect(places.map((p) => p.scale)).toEqual([1, 1 - SHRINK, 1 - 2 * SHRINK])
    expect(places.map((p) => p.order)).toEqual([3, 2, 1])
    expect(height).toBe(60 + 2 * PEEK)
  })

  it('opens a list under its header, each toast at its own height with a gap between', () => {
    const { places, height } = placeStack([60, 80, 100], true, HEAD)
    expect(places.map((p) => p.height)).toEqual([60, 80, 100])
    expect(places.map((p) => p.shift)).toEqual([HEAD, HEAD + 60 + GAP, HEAD + 60 + GAP + 80 + GAP])
    expect(places.every((p) => p.scale === 1)).toBe(true)
    expect(height).toBe(HEAD + 60 + 80 + 100 + 2 * GAP)
  })

  it('is a single toast, open or closed', () => {
    expect(placeStack([60], false).height).toBe(60)
    expect(placeStack([60], true).height).toBe(60)
  })
})

describe('swipeResult', () => {
  const far = SWIPE.distance + 5
  it('dismisses a toast pulled far enough towards the side it is aligned to', () => {
    expect(swipeResult(far, 0, 1000, 'top', 'end')).toEqual({ x: 1, y: 0 })
    expect(swipeResult(-far, 0, 1000, 'top', 'start')).toEqual({ x: -1, y: 0 })
  })

  it('does not dismiss a toast pulled the other way, or not far enough', () => {
    expect(swipeResult(-far, 0, 1000, 'top', 'end')).toBeNull()
    expect(swipeResult(SWIPE.distance - 5, 0, 1000, 'top', 'end')).toBeNull()
  })

  it('dismisses a short pull that was quick', () => {
    expect(swipeResult(20, 0, 20, 'top', 'end')).toEqual({ x: 1, y: 0 })
  })

  it('takes either way from the middle', () => {
    expect(swipeResult(far, 0, 1000, 'top', 'center')).toEqual({ x: 1, y: 0 })
    expect(swipeResult(-far, 0, 1000, 'top', 'center')).toEqual({ x: -1, y: 0 })
  })

  it('takes the edge it stands on: up at the top, down at the bottom', () => {
    expect(swipeResult(0, -far, 1000, 'top', 'end')).toEqual({ x: 0, y: -1 })
    expect(swipeResult(0, far, 1000, 'top', 'end')).toBeNull()
    expect(swipeResult(0, far, 1000, 'bottom', 'end')).toEqual({ x: 0, y: 1 })
    expect(swipeResult(0, -far, 1000, 'bottom', 'end')).toBeNull()
  })

  it('follows the way it is mostly pulled', () => {
    expect(swipeResult(far, -10, 1000, 'top', 'end')).toEqual({ x: 1, y: 0 })
    expect(swipeResult(10, -far, 1000, 'top', 'end')).toEqual({ x: 0, y: -1 })
  })

  it('names the axes', () => {
    expect(swipeAxes('top', 'end')).toEqual({ x: 1, y: -1 })
    expect(swipeAxes('bottom', 'start')).toEqual({ x: -1, y: 1 })
  })
})

describe('PausableTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs once its time is up', () => {
    const done = vi.fn<() => void>()
    const timer = new PausableTimer(1000, done)
    timer.resume()
    vi.advanceTimersByTime(999)
    expect(done).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('waits while paused and goes on with what was left', () => {
    const done = vi.fn<() => void>()
    const timer = new PausableTimer(1000, done)
    timer.resume()
    vi.advanceTimersByTime(400)
    timer.pause()
    expect(timer.left).toBe(600)
    vi.advanceTimersByTime(10_000)
    expect(done).not.toHaveBeenCalled()
    timer.resume()
    vi.advanceTimersByTime(599)
    expect(done).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('pauses and resumes twice without losing time', () => {
    const done = vi.fn<() => void>()
    const timer = new PausableTimer(1000, done)
    timer.resume()
    vi.advanceTimersByTime(300)
    timer.pause()
    timer.pause()
    timer.resume()
    timer.resume()
    vi.advanceTimersByTime(300)
    timer.pause()
    expect(timer.left).toBe(400)
  })

  it('never runs for a time that is not finite, or once stopped', () => {
    const done = vi.fn<() => void>()
    new PausableTimer(Number.POSITIVE_INFINITY, done).resume()
    const stopped = new PausableTimer(1000, done)
    stopped.resume()
    stopped.stop()
    stopped.resume()
    vi.advanceTimersByTime(100_000)
    expect(done).not.toHaveBeenCalled()
  })
})
