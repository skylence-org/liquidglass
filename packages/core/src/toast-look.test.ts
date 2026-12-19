import { describe, expect, it } from 'vite-plus/test'

import { cardOf } from './card.ts'
import { TOAST_BLUR, TOAST_TINT, toastOptics } from './toast-look.ts'

// The numbers are the ones in Liquid Glass UI's GlassToast (glass-toast.tsx: TINT, BLUR, OPTICS, DARK),
// read from their source. A picture of their toast is not recorded here: see the lane's notes.
const BLACK: [number, number, number, number] = [0, 0, 0, 1]
const WHITE: [number, number, number, number] = [1, 1, 1, 1]
const resolve = (colour: string): [number, number, number, number] => (colour === '#000000' ? BLACK : WHITE)

describe('toastOptics', () => {
  it('has their tint and frost', () => {
    expect(TOAST_TINT).toBe(0.6)
    expect(TOAST_BLUR).toBe(10.25)
  })

  it('has their glass: a bend close to the edge, a 0.3 px line at 8% black, a frost that lets 11% through', () => {
    expect(toastOptics()).toMatchObject({
      borderColor: '#000000',
      borderAlpha: 0.08,
      borderWidth: 0.3,
      frostMix: 0.89,
      frostEdge: 1.15,
      saturation: 1.5,
      refraction: 1,
      bendDepth: 0.7,
      bendCurve: 12,
      dispersion: 0,
    })
  })

  it('has their dark glass: black tint, a 79% white line', () => {
    expect(toastOptics().dark).toEqual({ tint: 0.6, tintColor: '#000000', borderColor: '#ffffff', borderAlpha: 0.79 })
  })

  it('takes yours over theirs, a line colour or opacity of yours reaching dark glass too', () => {
    const optics = toastOptics({ borderColor: '#ff0000', borderAlpha: 0.5, saturation: 2 }, 0.3)
    expect(optics).toMatchObject({ borderColor: '#ff0000', borderAlpha: 0.5, saturation: 2, frostMix: 0.89 })
    expect(optics.dark).toMatchObject({ tint: 0.3, borderColor: '#ff0000', borderAlpha: 0.5 })
    expect(toastOptics({ dark: { borderAlpha: 0.2 } }).dark).toMatchObject({ borderAlpha: 0.2 })
  })

  it('draws light glass on a light surface and dark glass on a dark one, as card glass does', () => {
    const optics = toastOptics(undefined, TOAST_TINT)
    const light = cardOf(optics, TOAST_TINT, TOAST_BLUR, [1, 1, 1], [800, 600], resolve)
    const dark = cardOf(optics, TOAST_TINT, TOAST_BLUR, [0.1, 0.1, 0.1], [800, 600], resolve)
    expect(light.tone).toBe('light')
    expect(light.card).toMatchObject({ blur: 10.25, tint: 0.6, color: [1, 1, 1] })
    expect(dark.tone).toBe('dark')
    expect(dark.card).toMatchObject({ blur: 10.25, tint: 0.6, color: [0, 0, 0] })
  })
})
