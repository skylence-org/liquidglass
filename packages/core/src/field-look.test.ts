import { describe, expect, it } from 'vite-plus/test'

import type { GlassOptics } from './card.ts'
import { BudRow } from './droplets.ts'
import { fieldOf, fieldRoom, type FieldLook } from './field-look.ts'
import { lookUniforms, type Rgb, type Uniform } from './look.ts'
import fixture from './search.json' with { type: 'json' }

// GlassSearch's own glass (its OPTICS in glass-search.tsx), over the white page of their harness.
export const SEARCH_OPTICS: GlassOptics = {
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
