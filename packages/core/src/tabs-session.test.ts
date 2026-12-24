import { expect, it, vi } from 'vite-plus/test'

import type { Box } from './tabs-lens.ts'
import { Session } from './tabs-session.ts'

const FRAME = 1 / 60
const box = (x: number): Box => ({ x, y: 20, w: 60, h: 32, r: null })

/** Tabs that are on screen, the first of them selected, with no page behind them. */
function sessionOf(): Session {
  const root = { offsetWidth: 180, offsetHeight: 40, dataset: {} } as unknown as HTMLElement
  const session = new Session({ root, wake: () => {}, still: () => false, options: () => [] })
  session.visible = true
  session.select(box(30), false)
  return session
}

// The light of a press fades in 0.42 s, and a lens reaches the tab beside it sooner: both are on it then.
it('lights a lens as it lands, also while the light of the press still fades', () => {
  const session = sessionOf()
  const { landing, motion } = session
  const land = vi.spyOn(landing, 'land')
  session.start()
  motion.lightAt(0, 0)
  for (let i = 0; i < 30; i++) session.step(FRAME)
  motion.light.press = false
  session.select(box(90), true)
  const frames = Array.from({ length: 60 }, () => {
    session.step(FRAME)
    return { landed: land.mock.calls.length > 0, pressed: motion.light.glow.x > 0.004, lit: landing.lit }
  })
  expect(frames.find((frame) => frame.landed)).toEqual({ landed: true, pressed: true, lit: true })
})
