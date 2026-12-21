/**
 * The press spring of the slider, the switch and the checkbox, from the two props of Liquid Glass UI's #87:
 * `pressSpeed` (rad/s, default 16) and `pressBounce` (0 none to 1 most, default 0.4: zeta 1 - pressBounce, kept
 * between 0.05 and 1). Tempo is about timing and never reaches it.
 */

export type PressOptions = { pressSpeed: number; pressBounce: number }

export const PRESS_DEFAULTS: PressOptions = { pressSpeed: 16, pressBounce: 0.4 }

export function pressSpring({ pressSpeed, pressBounce }: PressOptions = PRESS_DEFAULTS): {
  omega: number
  zeta: number
} {
  return { omega: Math.max(pressSpeed, 0.01), zeta: Math.min(1, Math.max(0.05, 1 - pressBounce)) }
}
