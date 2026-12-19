import { describe, expect, it } from 'vite-plus/test'

import { putShadow } from './shadow-look.ts'

const written = (shadow: Parameters<typeof putShadow>[1], pressed: number, card = false): Record<string, number> => {
  const out: Record<string, number> = {}
  putShadow(
    (name, a) => {
      out[name] = a
    },
    shadow,
    pressed,
    card,
  )
  return out
}

describe('putShadow', () => {
  it("is button glass's own without a tuning, and longer under a press", () => {
    expect(written(undefined, 0)).toEqual({
      uShadow: 0.12 * 0.55,
      uShadowSoft: 34 * 0.6,
      uShadowOffset: 11,
      uShadowFlush: 0,
    })
    expect(written(undefined, 1)).toEqual({ uShadow: 0.12, uShadowSoft: 34, uShadowOffset: 22, uShadowFlush: 0 })
  })

  it('scales the reach and softness of a tuned shadow, not its strength', () => {
    const tuned = written({ softness: 0.5, offset: 0.25 }, 1)
    expect(tuned['uShadowSoft']).toBe(17)
    expect(tuned['uShadowOffset']).toBe(5.5)
    expect(tuned['uShadow']).toBe(0.12)
  })

  it('has no strength on a card, whose shadow is CSS', () => {
    expect(written(undefined, 1, true)['uShadow']).toBe(0)
  })
})
