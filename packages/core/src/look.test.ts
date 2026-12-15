import { describe, expect, it } from 'vite-plus/test'

import { lookUniforms, type Uniform } from './look.ts'

// What Liquid Glass UI's engine (bilalgursen/liquid-glass at ce60ac1) sent to its shader for a clear
// GlassLayer at rest, 240 × 80 px, rounded-full, on a white page at device pixel ratio 1:
// recorded from its WebGL calls.
const ENGINE: Record<string, readonly number[]> = {
  uBack: [0],
  uFront: [1],
  uAround: [2],
  uFrostPic: [3],
  uAroundBox: [-66, -66, 516, 369],
  uAroundScale: [0.3333333333333333],
  uReach: [66],
  uTextured: [1],
  uRefract: [44],
  uMag: [0],
  uDisp: [0.12],
  uBlurCenter: [0.35],
  uBlurEdge: [2.2],
  uBlurShift: [-1.7676547982373465],
  uFrost: [0.6],
  uBackSkip: [0],
  uFrostBlur: [0],
  uFrostMix: [1],
  uRadial: [0, 0],
  uBezel: [0, 0, 1, 0],
  uBezelShine: [0],
  uCssPx: [1.5],
  uSize: [256, 158],
  uRoom: [0, 0],
  uUnit: [0.6666666666666666],
  uDevicePx: [1.5],
  uCenter: [192, 75],
  uHalf: [180, 60],
  uBand: [0],
  uCorners: [59.25, 59.25, 59.25, 59.25],
  uFieldCorners: [59.25, 59.25, 59.25, 59.25],
  uBodyX: [0],
  uDrop: [0, 0, 0],
  uDropCount: [0],
  uBlob: [0, 0, 0, 0],
  uBlobShape: [0, 0],
  uBlobNeck: [0, 0],
  uBlobFade: [0, 0.5],
  uBlobMat: [0, 0, 1.6, 0.35],
  uBlobLine: [0, 0, 0, 1],
  uBlobLook: [1, 1, 1, 1],
  uBevel: [50.4],
  uRim: [0.55],
  uCaustic: [0.08],
  uInner: [0.1],
  uTopRefl: [0.3],
  uTopBase: [0.02],
  uRimWidth: [1],
  uFresnel: [0.02],
  uMirror: [1, 0.7, 34.800000000000004, 0.65],
  uSoft: [66],
  uSeen: [0.25, 0.35, 0.4, 1.8],
  uBounce: [0.6, 1],
  uFall: [1],
  uUnder: [0.08, 0.24],
  uBendCurve: [1.6],
  uEdgeBand: [0.35],
  uSaturation: [1],
  uFrostEdge: [1],
  uShadow: [0.066],
  uShadowSoft: [20.4],
  uShadowOffset: [11],
  uShadowFlush: [0],
  uSurface: [1, 1, 1],
  uColor: [1, 1, 1],
  uEdgeClear: [0.2],
  uBorder: [1, 1, 1],
  uBorderWidth: [0],
  uOutline: [1, 1, 1, 0],
  uOutlineWidth: [0],
  uBorderAlpha: [1],
  uLightDir: [6.123233995736766e-17, -1],
  uLightMix: [0],
  uGlow: [0, 0, 0, 0],
  uGlowHalo: [0, 0],
  uGlowBlob: [1],
  uLight: [0, 0, 1, 0],
  uNearCount: [0],
}

/** Every value as a list, rounded to 6 places, for the names given. */
function list(value: Uniform | readonly number[] | undefined): number[] {
  return typeof value === 'number' ? [value] : [...(value ?? [])]
}

function rounded(
  values: Record<string, Uniform | readonly number[] | undefined>,
  names: string[],
): Record<string, number[]> {
  return Object.fromEntries(names.map((name) => [name, list(values[name]).map((v) => Math.round(v * 1e6) / 1e6)]))
}

describe('lookUniforms', () => {
  it("gives the shader what Liquid Glass UI's engine gives its button glass", () => {
    const ours = lookUniforms({ width: 240, height: 80, dpr: 1, radius: 9999, surface: [1, 1, 1] })
    const names = Object.keys(ENGINE)
    expect(rounded(ours, names)).toEqual(rounded(ENGINE, names))
  })
})
