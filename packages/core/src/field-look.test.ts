import { describe, expect, it } from 'vite-plus/test'

import { BudRow } from './droplets.ts'
import { fieldOf, fieldRoom, type FieldLook } from './field-look.ts'
import inputFixture from './field.json' with { type: 'json' }
import { DEFAULTS, HEIGHTS, OPTICS, type InputSize } from './input-look.ts'
import { lookUniforms, type Rgb, type Uniform } from './look.ts'
import { SEARCH_OPTICS } from './search.ts'
import fixture from './search.json' with { type: 'json' }

const WHITE: Rgb = [1, 1, 1]
const resolve = (colour: string): [number, number, number, number] => {
  const hex = colour.replace('#', '')
  return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255).concat(1) as [
    number,
    number,
    number,
    number,
  ]
}

/** What our look gives a 320 x 48 field at rest, or with its droplets budded off (`apart`), against their recorded frame. */
function lookOf(apart: boolean): Record<string, Uniform> {
  const { look, tone } = fieldOf(SEARCH_OPTICS, 0.74, 3.5, WHITE, resolve)
  expect(tone).toBe('light')
  const bud = new BudRow()
  bud.place(
    [23, 79, 135].map((x) => ({ x, y: 1, r: 24 })),
    320,
  )
  // Theirs, at its last drawn frame: the first frame after rest is 1/60 s, then 62 of 16 ms.
  const frames = Number(apart) * 63
  for (let i = 0; i < frames; i++) bud.step(i === 0 ? 1 / 60 : 0.016, true)
  const shape = bud.shape(48)
  const field: FieldLook = { ...look, restHeight: 48, pull: shape.pull, drops: shape.drops, swing: shape.swing }
  return lookUniforms({
    width: 320,
    height: 48,
    dpr: 1,
    radius: 24,
    surface: WHITE,
    pose: {
      half: [160 - shape.pull / 2, 24],
      press: 0,
      room: fieldRoom(field),
      lightDir: [0, -1],
      lightMix: 0,
    },
    field,
  })
}

const flat = (u: Uniform | undefined): number[] => (u === undefined ? [] : typeof u === 'number' ? [u] : [...u])

/** The uniforms theirs recorded that ours does not match (to 1e-6), with both values. */
function differences(ours: Record<string, Uniform>, theirs: Record<string, number[]>): string[] {
  return Object.entries(theirs)
    .filter(([name, value]) => {
      const mine = flat(ours[name])
      return mine.length !== value.length || mine.some((v, i) => Math.abs(v - value[i]!) > 1e-6)
    })
    .map(([name, value]) => `${name}: ours ${JSON.stringify(ours[name])}, theirs ${JSON.stringify(value)}`)
}

function lastApart(): Record<string, number[]> {
  const merged: Record<string, number[]> = { ...fixture.apart.first.values }
  for (const frame of fixture.apart.frames) Object.assign(merged, frame.changed)
  return merged
}

describe('field glass against theirs', () => {
  it('draws the field at rest with every uniform theirs gave it', () => {
    expect(differences(lookOf(false), fixture.rest)).toEqual([])
  })

  it('draws the field with its layers budded off as theirs does', () => {
    expect(differences(lookOf(true), lastApart())).toEqual([])
  })

  it('keeps the room theirs kept around the field: 60 beside it, 20 above, 80 below', () => {
    const { look } = fieldOf(SEARCH_OPTICS, 0.74, 3.5, WHITE, resolve)
    expect(fieldRoom({ ...look, restHeight: 48, pull: 0, drops: [], swing: 0 })).toEqual({ x: 60, top: 20, bottom: 80 })
  })
})

// Glass of Liquid Glass UI's GlassInput (ce60ac1): a GlassLayer (clear, tint 0.74, blur 3.5, swell off) with
// Search's optics, the same field glass as Search's. field.json holds what its engine sent to the shader at rest,
// recorded from its WebGL calls (tools/reference/dump.mjs on harness/input.html).
const PAGE = { light: [1, 1, 1], dark: [28 / 255, 28 / 255, 30 / 255] } as const
type InputCase = (typeof inputFixture.cases)[keyof typeof inputFixture.cases]

/** What our field glass gives GlassInput's glass, 288 px wide, as its host draws it at rest (field.ts frame). */
function inputLook(c: InputCase): Record<string, Uniform> {
  const height = HEIGHTS[c.size as InputSize]
  const surface: Rgb = c.dark ? [...PAGE.dark] : [...PAGE.light]
  const { look } = fieldOf(OPTICS, DEFAULTS.tint, DEFAULTS.blur, surface, resolve)
  const field: FieldLook = { ...look, restHeight: height, pull: 0, drops: [], swing: 0 }
  return lookUniforms({
    width: 288,
    height,
    dpr: c.dpr,
    radius: 9999,
    surface,
    tint: DEFAULTS.tint,
    pose: { half: [144, height / 2], press: 0, room: fieldRoom(field), lightDir: [0, -1], lightMix: 0 },
    field,
  })
}

// Their engine's samplers: which texture unit each picture is on says nothing about the look.
const SAMPLERS = new Set(['uBack', 'uFront', 'uAround', 'uFrostPic'])

describe("GlassInput's field glass against theirs", () => {
  it.each(Object.entries(inputFixture.cases))('gives the shader every uniform theirs gave it: %s', (_, c) => {
    const theirs = Object.fromEntries(Object.entries(c.uniforms).filter(([name]) => !SAMPLERS.has(name)))
    expect(differences(inputLook(c), theirs)).toEqual([])
  })
})
