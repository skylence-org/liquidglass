import { describe, expect, it } from 'vite-plus/test'

import { cardOf, cardOptics } from './card.ts'
import dialog from './dialog.json' with { type: 'json' }
import { DIM, PANE_BLUR, PANE_TINT, paneOptics } from './dialog-look.ts'
import { lookUniforms, type LookInput, type Rgb, type Uniform } from './look.ts'

/** A colour as card.ts takes it, for the hex colours the pane uses. */
const hex = (value: string): readonly [number, number, number, number] => {
  const n = Number.parseInt(value.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1]
}

const list = (value: Uniform | readonly number[] | undefined): number[] =>
  typeof value === 'number' ? [value] : [...(value ?? [])]

/** The pane of a recorded case, as dialog.ts has the glass work it out: the card's with the dialog's optics, tint and frost. */
function paneInput(c: (typeof dialog.cases)[keyof typeof dialog.cases]): LookInput {
  const surface = c.surface.map((v) => v / 255) as unknown as Rgb
  const { card } = cardOf(cardOptics(paneOptics(), PANE_TINT), PANE_TINT, PANE_BLUR, surface, [800, 600], hex)
  const [width = 0, height = 0] = c.size
  return { width, height, dpr: c.dpr, radius: 38, surface, card }
}

// What Liquid Glass UI's engine sent to its shader for the pane of its GlassDialog (a GlassCard with the dialog's tint,
// frost and optics) open over four quadrants, on a light and a dark page, at 1 and 2 device pixels per CSS px
// (dialog.json, from tools/reference/dialog.mjs).
describe('lookUniforms, dialog pane', () => {
  it.each(Object.entries(dialog.cases))(
    "gives the shader what Liquid Glass UI's engine gives its dialog: %s",
    (_, c) => {
      const ours = lookUniforms(paneInput(c))
      for (const [name, theirs] of Object.entries(c.engine)) {
        const got = list(ours[name]).map((v) => Math.round(v * 1e6) / 1e6)
        expect([name, got]).toEqual([name, theirs.map((v) => Math.round(v * 1e6) / 1e6)])
      }
    },
  )

  it('is the card with the values of the dialog, and yours over them', () => {
    expect([DIM, PANE_TINT, PANE_BLUR]).toEqual([0.3, 0.6, 10.25])
    const own = paneOptics()
    expect(own).toMatchObject({ borderAlpha: 0.08, borderWidth: 0.3, frostMix: 0.89, bendDepth: 0.7, bendCurve: 12 })
    expect(own.dark).toEqual({ tintColor: '#000000', borderColor: '#ffffff', borderAlpha: 0.79 })
    // A line colour or opacity of yours applies to dark glass too; `dark` goes over that.
    const yours = paneOptics({ borderColor: '#ff0000', borderAlpha: 0.5, dark: { borderAlpha: 0.2 } })
    expect(yours.dark).toEqual({ tintColor: '#000000', borderColor: '#ff0000', borderAlpha: 0.2 })
    expect(yours.frostMix).toBe(0.89)
  })
})
