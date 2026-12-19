/** How far a drop shadow reaches and how soft it is, as shares of button glass's own (1 each). */
export type Shadow = { softness: number; offset: number }

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t

/**
 * Writes the drop shadow: its strength (none on a card, whose shadow is CSS), softness and offset, in
 * design units. Button glass's own, tuned by `shadow`; darker, softer and longer under a press.
 */
export function putShadow(
  put: (name: string, a: number) => void,
  shadow: Shadow | undefined,
  pressed: number,
  card: boolean,
): void {
  put('uShadow', card ? 0 : 0.12 * lerp(0.55, 1, pressed))
  put('uShadowSoft', 34 * lerp(0.6, 1, pressed) * Math.max(0.05, shadow?.softness ?? 1))
  put('uShadowOffset', 22 * lerp(0.5, 1, pressed) * Math.max(0, shadow?.offset ?? 1))
  put('uShadowFlush', 0)
}
