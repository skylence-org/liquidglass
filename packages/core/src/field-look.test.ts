import { describe, expect, it } from 'vite-plus/test'

import field from './field.json' with { type: 'json' }
import { fieldOf, fieldRoom, type FieldOptics } from './field-look.ts'
import { lookUniforms, type LookInput, type Uniform } from './look.ts'

// Glass of Liquid Glass UI's GlassInput (bilalgursen/liquid-glass at ce60ac1): a GlassLayer (clear,
// tint 0.74, blur 3.5, swell off) with Search's optics. field.json holds what its engine sent to the
// shader at rest, recorded from its WebGL calls (tools/reference/dump.mjs on harness/input.html).
const OPTICS: FieldOptics = {
  outlineColor: '#000000',
  outlineAlpha: 0.13,
  outlineWidth: 0.85,
  inner: 0.25,
  reflection: 0.25,
  caustic: 0.25,
  rim: 0.75,
  mirror: 0.25,
  saturation: 2,
  shadow: 1.74,
  shadowSoftness: 4.17,
  shadowOffset: 1.82,
  shadowFlush: true,
}

const HEIGHT = { sm: 32, md: 40, lg: 48 }
// The dark page of the recordings is #1c1c1e.
const PAGE = { light: [1, 1, 1], dark: [28 / 255, 28 / 255, 30 / 255] } as const

function inputOf(c: { size: string; dark: boolean; dpr: number }): LookInput {
  const look = fieldOf(OPTICS, 3.5, () => [0, 0, 0, 1])
  return {
    width: 288,
    height: HEIGHT[c.size as keyof typeof HEIGHT],
    dpr: c.dpr,
    radius: 9999,
    surface: c.dark ? PAGE.dark : PAGE.light,
    tint: 0.74,
    field: look,
  }
}

const list = (value: Uniform | readonly number[] | undefined): number[] =>
  typeof value === 'number' ? [value] : [...(value ?? [])]

/** Every value as a list, rounded to 6 places, for the names given. */
const rounded = (
  values: Record<string, Uniform | readonly number[] | undefined>,
  names: string[],
): Record<string, number[]> =>
  Object.fromEntries(names.map((name) => [name, list(values[name]).map((v) => Math.round(v * 1e6) / 1e6)]))

// Their engine's own, besides the ones that are not about the glass's look: the pictures it samples.
const SAMPLERS = new Set(['uBack', 'uFront', 'uAround', 'uFrostPic'])

describe('field glass', () => {
  it.each(Object.entries(field.cases))(
    "gives the shader what Liquid Glass UI's GlassInput gives its glass: %s",
    (_, c) => {
      const names = Object.keys(c.uniforms).filter((name) => !SAMPLERS.has(name))
      const ours = lookUniforms(inputOf(c))
      expect(rounded(ours, names)).toEqual(rounded(c.uniforms, names))
    },
  )

  it.each(Object.entries(field.cases))(
    'keeps the canvas as large as theirs, so the shadow has the room theirs has: %s',
    (_, c) => {
      const look = inputOf(c).field
      expect(look).toBeDefined()
      const room = fieldRoom(HEIGHT[c.size as keyof typeof HEIGHT], look!)
      const width = Math.round((288 + 2 * room.x) * c.dpr)
      const height = Math.round((HEIGHT[c.size as keyof typeof HEIGHT] + room.top + room.bottom) * c.dpr)
      expect([width, height]).toEqual(c.uniforms.uSize)
    },
  )

  it('keeps the room of kit glass whose shadow is left as it is', () => {
    // No tuned shadow: 8 px beside, 10 above and 0.8 of the height + 4 below, as a button has them.
    const room = fieldRoom(
      40,
      fieldOf(undefined, undefined, () => [0, 0, 0, 1]),
    )
    expect(room).toEqual({
      x: 8,
      top: 10,
      bottom: Math.round(40 * 0.8 + 4),
    })
  })
})
