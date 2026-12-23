import { expect, it } from 'vite-plus/test'

import { heldStill, holdStill } from './interaction.ts'

it('holds a trigger still for as long as one of its popups is open', () => {
  // (Asked for its document only, to find the glass on it: there is none.)
  const trigger = { ownerDocument: {} } as Element
  holdStill(trigger, true)
  holdStill(trigger, true)
  holdStill(trigger, false)
  expect(heldStill(trigger)).toBe(true)
  holdStill(trigger, false)
  expect(heldStill(trigger)).toBe(false)
})
