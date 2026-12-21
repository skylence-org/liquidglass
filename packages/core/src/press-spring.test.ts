import { describe, expect, it } from 'vite-plus/test'

import { checkboxState, stepCheckbox } from './checkbox-look.ts'
import { PRESS_DEFAULTS, pressSpring, type PressOptions } from './press-spring.ts'
import { stepSlider, sliderState } from './slider-lens.ts'
import { stepSwitch, switchState } from './switch-lens.ts'

// pressSpeed and pressBounce (their #87): the press spring of the slider, the switch and the checkbox. The
// defaults are the spring they all had (omega 16, zeta 0.6); tempo stays about timing and does not reach it.

/** The press, held for `frames` 16 ms frames on each control: how far it has come, and its highest. */
type Held = (press: PressOptions | undefined, frames: number) => { at: number; peak: number }

function run(step: () => boolean, read: () => number, frames: number): { at: number; peak: number } {
  let peak = 0
  for (let i = 0; i < frames; i++) {
    step()
    peak = Math.max(peak, read())
  }
  return { at: read(), peak }
}

const held: Record<string, Held> = {
  slider(press, frames) {
    const s = sliderState(0.5)
    s.pressed = true
    return run(
      () => stepSlider(s, 0.5, 300, 0.016, false, press),
      () => s.press.x,
      frames,
    )
  },
  switch(press, frames) {
    const s = switchState(false)
    s.pressed = true
    return run(
      () => stepSwitch(s, false, 0.016, false, 0.3, press),
      () => s.press.x,
      frames,
    )
  },
  checkbox(press, frames) {
    const s = checkboxState(false)
    s.pressed = true
    return run(
      () => stepCheckbox(s, false, 0.016, false, press),
      () => s.press.x,
      frames,
    )
  },
}

describe('pressSpring', () => {
  it('is the spring the controls had: speed 16, bounce 0.4', () => {
    expect(pressSpring()).toEqual({ omega: 16, zeta: 0.6 })
    expect(pressSpring({ pressSpeed: 16, pressBounce: 0.4 })).toEqual({ omega: 16, zeta: 0.6 })
  })

  it('keeps the speed above 0 and the damping between 0.05 and 1', () => {
    expect(pressSpring({ ...PRESS_DEFAULTS, pressSpeed: 0 }).omega).toBe(0.01)
    expect(pressSpring({ ...PRESS_DEFAULTS, pressBounce: 5 }).zeta).toBe(0.05)
    expect(pressSpring({ ...PRESS_DEFAULTS, pressBounce: -1 }).zeta).toBe(1)
  })
})

describe.each(Object.keys(held))('the press of the %s', (name) => {
  const hold = held[name]!

  it('is the one it always was without the props', () => {
    expect(hold(PRESS_DEFAULTS, 40)).toEqual(hold(undefined, 40))
  })

  it('arrives sooner with a higher pressSpeed', () => {
    expect(hold({ ...PRESS_DEFAULTS, pressSpeed: 40 }, 4).at).toBeGreaterThan(hold(undefined, 4).at)
    expect(hold({ ...PRESS_DEFAULTS, pressSpeed: 6 }, 4).at).toBeLessThan(hold(undefined, 4).at)
  })

  it('overshoots with pressBounce and not without', () => {
    expect(hold({ ...PRESS_DEFAULTS, pressBounce: 0.9 }, 80).peak).toBeGreaterThan(hold(undefined, 80).peak)
    expect(hold({ ...PRESS_DEFAULTS, pressBounce: 0 }, 80).peak).toBeLessThanOrEqual(1)
  })
})
