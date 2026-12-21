import { describe, expect, it } from 'vite-plus/test'

import card from './card.json' with { type: 'json' }
import { cardOf, cardOptics } from './card.ts'
import { backSkipOf, frostPassOf } from './card-look.ts'
import { deviceHeight, deviceWidth, lookUniforms, roomFor, type LookInput, type Rgb, type Uniform } from './look.ts'
import { Motion } from './motion.ts'
import { bodyOf, poseOf } from './pose.ts'
import { tintedOf } from './tinted.ts'
import tinted from './tinted.json' with { type: 'json' }

// What Liquid Glass UI's engine (bilalgursen/liquid-glass at ce60ac1) sent to its shader for a clear
// GlassLayer at rest on a white page, in a host of each size and corner radius: recorded from its
// WebGL calls.
const FIXTURES: Record<
  string,
  { input: Parameters<typeof lookUniforms>[0]; engine: Record<string, readonly number[]> }
> = {
  'pill 240 × 80': {
    input: { width: 240, height: 80, dpr: 1, radius: 9999, surface: [1, 1, 1] },
    engine: {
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
    },
  },
  'square 200 × 200, 28 px corners': {
    input: { width: 200, height: 200, dpr: 1, radius: 28, surface: [1, 1, 1] },
    engine: {
      uBack: [0],
      uFront: [1],
      uAround: [2],
      uFrostPic: [3],
      uAroundBox: [-57.599999999999994, -57.599999999999994, 244.79999999999998, 339.59999999999997],
      uAroundScale: [0.8333333333333334],
      uReach: [57.599999999999994],
      uTextured: [1],
      uRefract: [44],
      uMag: [0],
      uDisp: [0.12],
      uBlurCenter: [0.35],
      uBlurEdge: [2.2],
      uBlurShift: [-0.44572670334998404],
      uFrost: [0.6],
      uBackSkip: [0],
      uFrostBlur: [0],
      uFrostMix: [1],
      uRadial: [0, 0],
      uBezel: [0, 0, 1, 0],
      uBezelShine: [0],
      uCssPx: [0.6],
      uSize: [216, 374],
      uRoom: [0, 0],
      uUnit: [1.6666666666666667],
      uDevicePx: [0.6],
      uCenter: [64.8, 66],
      uHalf: [60, 60],
      uBand: [17.639999999999997],
      uCorners: [16.8, 16.8, 16.8, 16.8],
      uFieldCorners: [17.639999999999997, 17.639999999999997, 17.639999999999997, 17.639999999999997],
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
      uBevel: [20.16],
      uRim: [0.55],
      uCaustic: [0.08],
      uInner: [0.1],
      uTopRefl: [0.3],
      uTopBase: [0.02],
      uRimWidth: [1],
      uFresnel: [0.02],
      uMirror: [1, 0.7, 33.407999999999994, 0.65],
      uSoft: [57.599999999999994],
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
    },
  },
  'pill 160 × 40': {
    input: { width: 160, height: 40, dpr: 1, radius: 9999, surface: [1, 1, 1] },
    engine: {
      uBack: [0],
      uFront: [1],
      uAround: [2],
      uFrostPic: [3],
      uAroundBox: [-72, -72, 672, 402],
      uAroundScale: [0.16666666666666666],
      uReach: [72],
      uTextured: [1],
      uRefract: [44],
      uMag: [0],
      uDisp: [0.12],
      uBlurCenter: [0.35],
      uBlurEdge: [2.2],
      uBlurShift: [-2.7676547982373463],
      uFrost: [0.6],
      uBackSkip: [0],
      uFrostBlur: [0],
      uFrostMix: [1],
      uRadial: [0, 0],
      uBezel: [0, 0, 1, 0],
      uBezelShine: [0],
      uCssPx: [3],
      uSize: [176, 86],
      uRoom: [0, 0],
      uUnit: [0.3333333333333333],
      uDevicePx: [3],
      uCenter: [264, 90],
      uHalf: [240, 60],
      uBand: [0],
      uCorners: [58.5, 58.5, 58.5, 58.5],
      uFieldCorners: [58.5, 58.5, 58.5, 58.5],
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
      uSoft: [72],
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
    },
  },
  '200 × 120, 24 px corners, at 2x': {
    input: { width: 200, height: 120, dpr: 2, radius: 24, surface: [1, 1, 1] },
    engine: {
      uBack: [0],
      uFront: [1],
      uAround: [2],
      uFrostPic: [3],
      uAroundBox: [-66, -66, 348, 362],
      uAroundScale: [0.5],
      uReach: [66],
      uTextured: [1],
      uRefract: [44],
      uMag: [0],
      uDisp: [0.12],
      uBlurCenter: [0.35],
      uBlurEdge: [2.2],
      uBlurShift: [-0.18269229751619034],
      uFrost: [0.6],
      uBackSkip: [0],
      uFrostBlur: [0],
      uFrostMix: [1],
      uRadial: [0, 0],
      uBezel: [0, 0, 1, 0],
      uBezelShine: [0],
      uCssPx: [1],
      uSize: [432, 460],
      uRoom: [0, 0],
      uUnit: [2],
      uDevicePx: [0.5],
      uCenter: [108, 70],
      uHalf: [100, 60],
      uBand: [17.639999999999997],
      uCorners: [24, 24, 24, 24],
      uFieldCorners: [24, 24, 24, 24],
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
      uBevel: [28.799999999999997],
      uRim: [0.55],
      uCaustic: [0.08],
      uInner: [0.1],
      uTopRefl: [0.3],
      uTopBase: [0.02],
      uRimWidth: [1],
      uFresnel: [0.02],
      uMirror: [1, 0.7, 34.8, 0.65],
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
    },
  },
}

// The same 240 × 80 pill as clear glass, GlassLayer's tint={0}: the engine sent this.
const CLEAR: typeof FIXTURES = {
  'pill 240 × 80, tint 0': {
    input: { width: 240, height: 80, dpr: 1, radius: 9999, surface: [1, 1, 1], tint: 0 },
    engine: {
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
      uFrost: [0],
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
    },
  },
}

/**
 * The same glass (240 × 80 pill, white page) hovered and pressed 30 px right of its centre and 10
 * above it, once every spring has come to rest: the mouse held still over it, and held down. The
 * light of the press holds while the press does (tools/reference/trace.mjs, `hover` and `press`).
 */
const SETTLED: Record<string, { pressed: boolean; engine: Record<string, readonly number[]> }> = {
  hovered: {
    pressed: false,
    engine: {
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
      uHalf: [182.30769230769232, 66.92307692307692],
      uBand: [0],
      uCorners: [66.17307692307692, 66.17307692307692, 66.17307692307692, 66.17307692307692],
      uFieldCorners: [66.17307692307692, 66.17307692307692, 66.17307692307692, 66.17307692307692],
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
      uMirror: [1, 0.7, 38.28, 0.65],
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
      uLightDir: [0.9483236552061993, -0.31730465640509214],
      uLightMix: [1],
      uGlow: [0, 0, 0, 0],
      uGlowHalo: [0, 0],
      uGlowBlob: [1],
      uLight: [0, 0, 1, 0],
      uNearCount: [0],
    },
  },
  pressed: {
    pressed: true,
    engine: {
      uBack: [0],
      uFront: [1],
      uAround: [2],
      uFrostPic: [3],
      uAroundBox: [-66, -66, 519, 369],
      uAroundScale: [0.3333333333333333],
      uReach: [66],
      uTextured: [1],
      uRefract: [37],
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
      uSize: [258, 158],
      uRoom: [0, 0],
      uUnit: [0.6666666666666666],
      uDevicePx: [1.5],
      uCenter: [193.5, 75],
      uHalf: [189.14285714285717, 69.14285714285715],
      uBand: [0],
      uCorners: [68.39285714285715, 68.39285714285715, 68.39285714285715, 68.39285714285715],
      uFieldCorners: [68.39285714285715, 68.39285714285715, 68.39285714285715, 68.39285714285715],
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
      uBevel: [62],
      uRim: [0.55],
      uCaustic: [0.08],
      uInner: [0.1],
      uTopRefl: [0.3],
      uTopBase: [0.02],
      uRimWidth: [1],
      uFresnel: [0.02],
      uMirror: [1, 0.7, 38.28, 0.65],
      uSoft: [66],
      uSeen: [0.25, 0.35, 0.4, 1.8],
      uBounce: [0.6, 1],
      uFall: [1],
      uUnder: [0.08, 0.24],
      uBendCurve: [1.6],
      uEdgeBand: [0.35],
      uSaturation: [1],
      uFrostEdge: [1],
      uShadow: [0.12],
      uShadowSoft: [34],
      uShadowOffset: [22],
      uShadowFlush: [0],
      uSurface: [1, 1, 1],
      uColor: [1, 1, 1],
      uEdgeClear: [0.2],
      uBorder: [1, 1, 1],
      uBorderWidth: [0],
      uOutline: [1, 1, 1, 0],
      uOutlineWidth: [0],
      uBorderAlpha: [1],
      uLightDir: [0.9483236552061993, -0.31730465640509214],
      uLightMix: [1],
      uGlow: [42.8571537562779, -14.285703386579241, 558, 3.55],
      uGlowHalo: [0, 0],
      uGlowBlob: [1],
      uLight: [45, -15, 270, 0.3],
      uNearCount: [0],
    },
  },
}

/** The glass hovered (and pressed), stepped until it rests. */
function settled(pressed: boolean): LookInput {
  const motion = new Motion()
  motion.hovered = true
  if (pressed) {
    motion.pressed = true
    motion.flashAt(30, -10, { halfWidth: 125, halfHeight: 42, width: 240, height: 80 }, 1)
    motion.lightAt(30, -10)
  }
  for (let i = 0; i < 600; i++) motion.step(1 / 60, 240, false)
  const pose = poseOf(motion, bodyOf(motion, 240, 80), [1, 1, 1], { dx: 30, dy: -10, mix: 1 })
  return { width: 240, height: 80, dpr: 1, radius: 9999, surface: [1, 1, 1], pose }
}

/** The uniforms of ours that differ from the engine's by 1e-4 or more, or have another length. */
function offBy(ours: Record<string, Uniform>, engine: Record<string, readonly number[]>): string[] {
  return Object.entries(engine)
    .filter(([name, value]) => {
      const mine = list(ours[name])
      return mine.length !== value.length || value.some((v, i) => !(Math.abs((mine[i] ?? Number.NaN) - v) < 1e-4))
    })
    .map(([name]) => name)
}

function list(value: Uniform | readonly number[] | undefined): number[] {
  return typeof value === 'number' ? [value] : [...(value ?? [])]
}

/** Every value as a list, rounded to 6 places, for the names given. */
function rounded(
  values: Record<string, Uniform | readonly number[] | undefined>,
  names: string[],
): Record<string, number[]> {
  return Object.fromEntries(names.map((name) => [name, list(values[name]).map((v) => Math.round(v * 1e6) / 1e6)]))
}

describe('lookUniforms', () => {
  it.each(Object.entries(SETTLED))(
    "gives the shader what Liquid Glass UI's engine gives its button glass, settled: %s",
    (_, { pressed, engine }) => {
      // Within 1e-4: the engine measures where the press landed from the host's box on screen,
      // scaled by the browser in single precision (8e-6 px off here); here it lands 30 px from the
      // centre exactly.
      expect(offBy(lookUniforms(settled(pressed)), engine)).toEqual([])
    },
  )

  it.each(Object.entries({ ...FIXTURES, ...CLEAR }))(
    "gives the shader what Liquid Glass UI's engine gives its button glass: %s",
    (_, { input, engine }) => {
      const names = Object.keys(engine)
      expect(rounded(lookUniforms(input), names)).toEqual(rounded(engine, names))
    },
  )
})

type Tinted = (typeof tinted.rest)[keyof typeof tinted.rest]

/** A colour of 0 to 255 as 0 to 1. */
const unit = (c: readonly number[]): number[] => c.map((v) => v / 255)
const rgb = (c: readonly number[]): Rgb => [c[0] ?? 0, c[1] ?? 0, c[2] ?? 0]
const rgba = (c: readonly number[]): readonly [number, number, number, number] => [...rgb(c), c[3] ?? 1]

/** The tinted glass of a recorded case, as tinted.ts works it out from the page's colours. */
function tintedInput(c: Tinted): LookInput['tinted'] {
  const [width, colour] = (c.border ?? [0, [0, 0, 0, 0]]) as [number, number[]]
  const paint = { fill: rgba(unit(c.fill)), borderWidth: width, border: rgba(unit(colour)), cannot: false }
  const { color, border } = tintedOf(paint, rgb(unit(c.surface)))
  return { color, border }
}

// What the engine sent for a tinted GlassLayer (`material="tinted"`) in a 240 × 80 host whose CSS
// background is #3b82f6 unless said otherwise: at rest (dump.mjs), and hovered and pressed until it
// rests (the last frame of trace.mjs `press` with FILL). `fill` and `border` are the colours as the
// page resolves them (the half-alpha fill comes back from the canvas as 60 129 245 at 128).
describe('lookUniforms, tinted', () => {
  it.each(Object.entries(tinted.rest))(
    "gives the shader what Liquid Glass UI's engine gives its tinted button glass: %s",
    (_, c) => {
      const input: LookInput = {
        width: 240,
        height: 80,
        dpr: 1,
        radius: c.radius,
        surface: rgb(unit(c.surface)),
        tinted: tintedInput(c),
      }
      const names = Object.keys(c.engine)
      expect(rounded(lookUniforms(input), names)).toEqual(rounded(c.engine, names))
    },
  )

  it("gives the shader what Liquid Glass UI's engine gives its tinted button glass, hovered and pressed", () => {
    const input = { ...settled(true), tinted: tintedInput(tinted.rest['pill on a white page']) }
    // The engine draws its last frame of this press one frame before the spread of its flash
    // settles (557.807 of 558): nothing asks for another frame then on tinted glass, as the rim's
    // picture of the surroundings does on clear glass (where the recording ends on 558). Here the
    // flash has settled.
    const engine = { ...tinted.pressed, uGlow: [42.8571537562779, -14.285703386579241, 558, 3.55] }
    expect(offBy(lookUniforms(input), engine)).toEqual([])
  })

  it('cannot paint a background image, a dashed border, or nothing at all', () => {
    const paint = { fill: [1, 0, 0, 1] as const, borderWidth: 0, border: [0, 0, 0, 0] as const, cannot: false }
    const white: Rgb = [1, 1, 1]
    expect(tintedOf(paint, white).unpaintable).toBe(false)
    expect(tintedOf({ ...paint, cannot: true }, white).unpaintable).toBe(true)
    expect(tintedOf({ ...paint, fill: [1, 0, 0, 0.01] }, white).unpaintable).toBe(true)
    // A border alone is enough: the glass is the surface's colour with a line.
    expect(tintedOf({ ...paint, fill: [1, 0, 0, 0], borderWidth: 1, border: [0, 0, 0, 1] }, white).unpaintable).toBe(
      false,
    )
  })
})

type CardCase = (typeof card.cases)[keyof typeof card.cases]

/** A colour as card.ts takes it, for the hex colours the card uses. */
const hex = (value: string): readonly [number, number, number, number] => {
  const n = Number.parseInt(value.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1]
}

/** The card of a recorded case, as backdrop.ts works it out from the page. */
function cardInput(c: CardCase): LookInput {
  const surface = rgb(unit(c.surface))
  const { card: look } = cardOf(cardOptics(), undefined, undefined, surface, [800, 600], hex)
  const fill = 'fill' in c ? c.fill : undefined
  const paint =
    fill === undefined
      ? undefined
      : tintedOf(
          {
            fill: rgba([...unit(fill.slice(0, 3)), fill[3] ?? 1]),
            borderWidth: 0,
            border: [0, 0, 0, 0],
            cannot: false,
          },
          surface,
        )
  return {
    width: 200,
    height: 200,
    dpr: c.dpr,
    radius: 28,
    surface,
    card: look,
    ...(paint === undefined ? {} : { tinted: { color: paint.color, border: paint.border } }),
  }
}

const pass = (input: LookInput) => frostPassOf(input, deviceWidth(input), deviceHeight(input))

// What the engine sent for Liquid Glass UI's GlassCard
// page, at 1 and 2 device pixels per CSS px (card.json, from dump.mjs).
/** A 448 × 46 tile at 2x, with these corners. */
const tile = (corners: LookInput['corners'], radius: number): Record<string, Uniform> =>
  lookUniforms({ width: 448, height: 46, dpr: 2, radius, corners, surface: [1, 1, 1] })

describe('lookUniforms, card', () => {
  it.each(Object.entries(card.cases))(
    "gives the shader what Liquid Glass UI's engine gives its card glass: %s",
    (_, c) => {
      const names = Object.keys(c.engine)
      expect(rounded(lookUniforms(cardInput(c)), names)).toEqual(rounded(c.engine, names))
    },
  )

  it('gives each corner its own radius where the host has them: the ends of a block of tiles', () => {
    const per = 46 / 120
    // The first tile of a block: round on top, square below. The last: the other way round.
    const first = tile([18, 18, 0, 0], 18)
    expect(first['uCorners']).toEqual([18 / per, 18 / per, 0, 0])
    expect(first['uRadius']).toBeCloseTo(18 / per)
    const last = tile([0, 0, 18, 18], 0)
    expect(last['uCorners']).toEqual([0, 0, 18 / per, 18 / per])
    // The bend follows corners at least as round as it is deep: a square corner stays as its band is.
    const band = first['uBand'] as number
    expect(band).toBeLessThan(18 / per)
    expect(first['uFieldCorners']).toEqual([18 / per, 18 / per, band, band])
    // Corners that are all alike are the one radius, and a pill has no corners of its own.
    expect(tile(undefined, 18)['uCorners']).toEqual([18 / per, 18 / per, 18 / per, 18 / per])
    expect(tile([30, 30, 0, 0], 9999)['uCorners']).toEqual(tile(undefined, 9999)['uCorners'])
  })

  it('keeps no more room below the card than above it, and frosts larger cards in two passes', () => {
    const input = cardInput(card.cases['clear, light page, dpr 1'])
    expect(roomFor(input)).toEqual({ x: 8, top: 10, bottom: 10 })
    expect(pass(input)).toBeNull()
    expect(backSkipOf(input)).toBe(0)
    const sharp = { ...input, dpr: 2 }
    expect(pass(sharp)).toEqual({ texel: 2, width: 217, height: 221 })
    expect(backSkipOf(sharp)).toBe(1)
    // Tinted glass frosts nothing.
    expect(pass(cardInput(card.cases['tinted, light page, dpr 2']))).toBeNull()
  })

  it('takes a tint, lines and colours of yours over its own, and its dark glass follows them', () => {
    const white: Rgb = [1, 1, 1]
    const dark: Rgb = [0.1, 0.1, 0.1]
    const optics = cardOptics({ borderAlpha: 0.3, borderColor: '#ff0000' }, 0.4)
    const light = cardOf(optics, 0.4, 0, white, [800, 600], hex)
    expect(light.card.tint).toBe(0.4)
    expect(light.tone).toBe('light')
    expect(light.card.blur).toBe(0)
    expect(light.card.border).toEqual({ color: [1, 0, 0], alpha: 0.3, width: 0.95 })
    expect(light.card.outline).toBeNull()
    const onDark = cardOf(optics, 0.4, undefined, dark, [800, 600], hex)
    expect(onDark.card.tint).toBe(0.4)
    expect(onDark.tone).toBe('dark')
    expect(onDark.card.color).toEqual([40 / 255, 40 / 255, 40 / 255])
    expect(onDark.card.border).toEqual({ color: [1, 0, 0], alpha: 0.3, width: 0.95 })
    expect(onDark.card.outline).toEqual({ color: [0, 0, 0], alpha: 0.17, width: 0.1 })
  })
})
