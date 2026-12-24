/*!
 * Ported from Liquid Glass UI's Tab Bar (github.com/bilalgursen/liquid-glass, 4.0.3, 38ed8b9:
 * tabLens in engine.ts). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen; full notice in
 * glass-shader.ts. Its motion and its lens are moerat's Liquid Glass's (github.com/unzoid/liquid-glass,
 * MIT License); full notice in tab-bar-motion.ts.
 */

/**
 * The glass shader with the optics of a tab bar's lens in it. glass-shader.ts stays as it was copied: this is a second
 * program, made from the same text at a few places, which only an app with a tab bar has. What lies behind the lens is
 * put together here, on the GPU: the page (as every glass reads it), the bar's own glass over it, as it was drawn on this
 * frame (`uBar`), and the resting pill. (Theirs paints the three into a 2D canvas and uploads it, on every frame.)
 */

import { FRAGMENT } from './glass-shader.ts'

const UNIFORMS = `// How far the lens is up, its size with it, how much it magnifies, and 1 on dark glass.
uniform vec4 uTab;
// The bar's glass, and where its picture lies: its corner and its size, in design units of the lens's canvas.
uniform sampler2D uBar;
uniform vec4 uBarBox;
// The resting pill: its centre and half size in design units, and its colour with how much of it is left.
uniform vec4 uPill, uPillColor;
`

const BAR = `// The page at a point of the lens's canvas with the bar's glass and the resting pill over it.
vec3 onBar(vec3 page, vec2 d, float lod) {
  vec2 at = (d - uBarBox.xy) / uBarBox.zw;
  if (all(greaterThan(at, vec2(0.0))) && all(lessThan(at, vec2(1.0)))) {
    vec4 bar = textureLod(uBar, vec2(at.x, 1.0 - at.y), lod);
    page = bar.rgb + (1.0 - bar.a) * page;
  }
  vec2 v = d - uPill.xy;
  float r = min(uPill.z, uPill.w);
  float edge = length(v - clamp(v, r - uPill.zw, uPill.zw - r)) - r;
  return mix(page, uPillColor.rgb, uPillColor.a * clamp(0.5 - edge / uDevicePx, 0.0, 1.0));
}
`

const LENS = `// The lifted lens of a tab bar, in CSS px. Two rays per point: the bar and the page behind it pass
// round the lens, not magnified, pushed out past the rim they were near (so the bar's own edge
// bends in towards the middle), while the labels on the front layer are magnified and curl in at
// the rim.
float tabProfile(float within, float band) {
  float t = clamp(within / max(band, 1e-4), 0.0, 1.0);
  return 1.0 - sqrt(t * (2.0 - t));
}
vec3 tabField(vec2 p, vec2 h) {
  float r = min(h.x, h.y);
  vec2 v = p - clamp(p, r - h, h - r);
  float l = length(v);
  return vec3(l > 1e-4 ? v / l : vec2(0.0, -1.0), l - r);
}
vec2 tabUv(vec2 p) {
  return toUv(uCenter + vec2(uBodyX, 0.0) + p * uCssPx);
}
vec3 tabSeen(vec2 p, vec2 h) {
  vec3 f = tabField(p, h);
  if (f.z >= 0.0) return backdrop(tabUv(p), 0.0);
  float within = -f.z;
  float size = 2.0 * min(h.x, h.y);
  float inner = min(60.0, 0.15 * size) * uTab.x * tabProfile(within, min(0.1 * size, 20.0) * uTab.x);
  float below = 9.0 * uTab.y * tabProfile(within + inner, 36.0);
  vec3 ground = backdrop(tabUv(p + f.xy * (below * uTab.x - inner)), 0.0);
  float material = 0.2 * size * uTab.x * tabProfile(within, 0.16 * size);
  float content = 17.5 * uTab.x * tabProfile(within + material, 11.2);
  vec4 label = textureLod(uFront, tabUv((p - f.xy * (material + content)) / max(uTab.z, 1e-3)), 0.0);
  // (On dark glass the ink takes some of the light behind it.)
  label.rgb = min(label.rgb + label.a * uTab.w * 0.62 * max(ground - 0.06, 0.0), vec3(label.a));
  return label.rgb + ground * (1.0 - label.a);
}
vec3 tabLens(vec2 p) {
  vec2 h = uHalf / uCssPx;
  float px = uDevicePx / uCssPx;
  vec3 f = tabField(p, h);
  vec2 n = f.xy;
  float depth = max(-f.z, 0.0);
  vec3 seen = tabSeen(p, h);
  // The colours part along the rim: seven images, each in its share of the spectrum.
  if (depth < 14.0) {
    vec2 way = mat2(-0.258819, 0.965926, 0.965926, 0.258819) * n * (2.0 * min(h.x, h.y) * uTab.x / 57.0);
    vec3 w1 = tabSeen(p + way, h);
    vec3 c1 = tabSeen(p - way, h);
    vec3 w2 = tabSeen(p + 2.0 * way, h);
    vec3 c2 = tabSeen(p - 2.0 * way, h);
    vec3 w3 = tabSeen(p + 3.0 * way, h);
    vec3 c3 = tabSeen(p - 3.0 * way, h);
    vec3 parted = vec3(
      (w1.r + 2.0 * w2.r + 3.0 * w3.r) / 6.0,
      (3.0 * seen.g + 2.0 * (w1.g + c1.g) + w2.g + c2.g) / 9.0,
      (c1.b + 2.0 * c2.b + 3.0 * c3.b) / 6.0);
    seen = mix(seen, parted, (1.0 - depth / 14.0) * smoothstep(0.0, px, depth) * uTab.x);
  }
  return seen;
}
`

/** `source` with the one place it has `text` changed to `by`. */
function changed(source: string, text: string, by: string): string {
  const parts = source.split(text)
  if (parts.length !== 2) throw new Error(`tab-bar-shader: the glass shader has ${parts.length - 1} of "${text}"`)
  return parts.join(by)
}

/** The shader's name for the renderer (webgl.ts, `learn`). */
export const TAB_BAR_SHADER = 'tab-bar'

const OVER_SURFACE = '  return c.rgb + (1.0 - c.a) * uSurface;\n}'
const BACKDROP = '  vec4 c = textureLod(uBack, st, max(lod - uBackSkip, 0.0));\n'
const AROUND = '  vec4 c = textureLod(uAround, vec2(st.x, 1.0 - st.y), log2(max(spread * uAroundScale, 1.0)));\n'
const PAGE = '  vec3 page = c.rgb + (1.0 - c.a) * uSurface;\n'
const FROSTED = '// Frosted glass: the backdrop under a gaussian blur'
const BEND = 'if (uTextured > 0.5 && uBezel.x > 0.0) {\n    // Bezel bend'

export function tabBarFragment(): string {
  const edits: [string, string][] = [
    ['uniform float uBezelShine;', `uniform float uBezelShine;\n${UNIFORMS}`],
    ['vec3 backdrop(vec2 st, float lod) {', `${BAR}vec3 backdrop(vec2 st, float lod) {`],
    [
      BACKDROP + OVER_SURFACE,
      `${BACKDROP}${PAGE}  return onBar(page, vec2(st.x, 1.0 - st.y) * uSize / uUnit, lod);\n}`,
    ],
    [AROUND + OVER_SURFACE, `${AROUND}${PAGE}  return onBar(page, d, log2(max(spread * uUnit, 1.0)));\n}`],
    [FROSTED, LENS + FROSTED],
    [BEND, `if (uTab.x > 0.0) glass = tabLens((local - vec2(uBodyX, 0.0)) / uCssPx);\n  else ${BEND}`],
  ]
  return edits.reduce((source, [text, by]) => changed(source, text, by), FRAGMENT)
}
