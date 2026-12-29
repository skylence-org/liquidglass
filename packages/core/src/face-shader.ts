/*!
 * The frosted face over a lens, from the fragment shader of Liquid Glass UI
 * (github.com/bilalgursen/liquid-glass, src/components/liquid-glass/engine.ts, commit 64e8148: its FACE parts,
 * those a slide's thumb uses). MIT License, Copyright (c) 2026 Bilal Abdullah Gürşen. It draws the regular
 * material of moerat's Liquid Glass (github.com/unzoid/liquid-glass), MIT License, Copyright (c) 2026 Glass HQ,
 * 2026 unzoid, 2026 ktiays (UiUi), 2025-2026 ktiays (IPR), 2024-Present ktiays (Respring). Full notices in NOTICE.
 */

/**
 * The glass shader (glass-shader.ts) with a face laid over the lens's own glass (slide-face.ts says which): a
 * program of its own, made when the first slide's thumb is drawn, so that every other glass keeps the shader
 * it has. The parts below go in at five places of that shader, which are looked up by their text.
 */

/** Its uniforms and what it is worked out with. Lengths are CSS px where a name says dist or within, design units elsewhere. */
const PARTS = `
uniform vec4 uFace, uFaceBend, uFaceLight, uFaceCast;
// How much its light leans to the pointer's side; under 0, the light is the lens's own.
uniform float uFaceAim;
// 0: it has no face on this frame, and is the lens's own glass alone.
uniform float uFaced;
// How much of the glass is the face, and how far its frost gathers.
uniform vec3 uFaceMore;
// The bend at a depth: all of it at the rim, none past the band.
float faceProfile(float within, float band) {
  float t = clamp(within / max(band, 1e-4), 0.0, 1.0);
  return 1.0 - sqrt(t * (2.0 - t));
}
float faceCover(float d, float px) {
  return 1.0 - smoothstep(-0.8 * px, 0.8 * px, d);
}
// A thin line that fades out from the edge towards positive d.
float faceLine(float d, float width, float px) {
  float line = 7.0 * (faceCover(d - width * 0.173, px) + faceCover(d - width * 0.827, px)) + 16.0 * faceCover(d - width * 0.5, px);
  return max(line / 30.0 - faceCover(d, px), 0.0);
}
// A gaussian edge: 0 far below x, 1 far above it.
float faceEdge(float x) {
  float a = abs(x) * 0.70710678;
  float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108)));
  float t2 = t * t;
  return 0.5 * (1.0 + sign(x) * (1.0 - 1.0 / (t2 * t2)));
}
float faceLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// The light on a face: a faint shade inside the lit edge and along the flanks, a sheen just inside the rim, and a
// thin line of light on it. follow: how much of it comes from the pointer's side, and not from straight above.
vec3 faceFinish(vec3 seen, vec2 n, float d, float px, vec2 light, float follow) {
  if (d <= -18.0 || follow < 0.0) return seen;
  float depth = max(-d, 0.0);
  vec2 from = normalize(mix(vec2(0.0, -1.0), uLightDir, follow) + vec2(1e-4, 0.0));
  float facing = follow > 0.0 ? dot(n, from) : -n.y;
  float flank = 1.0 - abs(facing);
  float bump = depth < 7.0 ? smoothstep(0.0, 7.0, depth) : 1.0 - smoothstep(7.0, 18.0, depth);
  seen *= 1.0 - 0.019 * (max(facing, 0.0) * bump + flank * (1.0 - smoothstep(5.0, 17.0, depth)));
  float shine = abs(facing * facing * facing);
  // The side the pointer is on is the lit one, the far side only answers it.
  shine *= mix(1.0, facing > 0.0 ? 2.8 : 0.6, follow);
  seen += (1.0 - seen) * light.y * shine * max(1.0 - depth / 6.0, 0.0);
  return min(seen + light.x * shine * faceLine(-d, 1.02, px) / max(faceCover(d, px), 1e-4), vec3(1.0));
}
// The dark line just outside the rim, over what lies there: darkest on the flanks.
float faceHairline(vec3 page, vec2 n, float d, float px, vec2 dark) {
  return faceLine(d, 0.85, px) * min(dark.x * mix(dark.y, 1.0, 1.0 - abs(n.y)) / max(faceLuma(page), 0.35), 0.9);
}
// The frost of a face, averaged as colour^gamma (uFaceBend.w).
vec3 faceFrost(vec2 p, float sigma) {
  float lod = max(log2(sigma * 0.8 * uUnit) - 0.5, 0.0);
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 32; i++) {
    float f = float(i) + 0.5;
    float r = sqrt(f / 32.0) * 2.5 * sigma;
    float a = f * 2.39996323;
    float w = exp(-0.5 * r * r / (sigma * sigma));
    sum += pow(max(backdrop(toUv(p + r * vec2(cos(a), sin(a))), lod), vec3(0.0)), vec3(uFaceBend.w)) * w;
    total += w;
  }
  return pow(sum / total, vec3(1.0 / uFaceBend.w));
}
// A face at a point d from the rim, n the way out there. frost: what lies behind, already bent and blurred.
// Its tone, the colour around it caught by the rim, and the light.
vec3 faceGlass(vec3 frost, vec2 local, vec2 n, float d) {
  float px = uDevicePx / uCssPx;
  float dist = d / uCssPx;
  float within = max(-dist, 0.0);
  float halfMin = min(uHalf.x, uHalf.y) / uCssPx;
  float luma = faceLuma(frost);
  float most = max(max(frost.r, frost.g), frost.b);
  float chroma = most - min(min(frost.r, frost.g), frost.b);
  float saturation = uFace.w * (1.0 - 0.38 * smoothstep(0.12, 0.72, chroma));
  vec3 seen = clamp(vec3(uFace.x + luma * (uFace.y - uFace.z * luma)) + (frost - luma) * saturation, 0.0, 1.0);
  // The outermost point sees both sides of the edge.
  if (within < 1.0) {
    float outer = max(16.0, halfMin * 0.5) * faceProfile(within, max(16.0, halfMin * 0.4));
    seen = mix(seen, faceFrost(uCenter + local + n * outer * uCssPx, uFaceMore.y), 0.6 * (1.0 - within));
  }
  vec3 lit = faceFinish(seen, n, dist, px, uFaceLight.xy, uFaceAim);
  // Colour brighter than what is under the rim, up to 60px off, spills onto it (read from the picture of the
  // surroundings: the glass's own ends well before that).
  float reach = min(12.0, 0.6 * halfMin);
  if (within < reach && uFaceAim >= 0.0) {
    float wash = 1.0 - within / reach;
    vec2 edge = uCenter + local - n * d;
    vec2 ray = n * 60.0 * uCssPx;
    float soft = uFaceMore.y * 1.6;
    vec3 far = around(edge + ray, soft);
    vec3 nearby = max(0.42 * around(edge + ray * 0.33, soft) + 0.34 * around(edge + ray * 0.66, soft) + 0.24 * far, 0.62 * far);
    float hue = max(max(nearby.r, nearby.g), nearby.b) - min(min(nearby.r, nearby.g), nearby.b);
    if (hue > 0.008) {
      vec3 delta = max(nearby - around(edge, soft), vec3(0.0));
      float peak = max(max(delta.r, delta.g), delta.b);
      if (peak > 0.0) {
        float bevel = faceLine(-dist, 1.2, px) / max(faceCover(dist, px), 1e-4);
        vec2 off = (local - n * d - vec2(uBodyX, 0.0)) / uHalf;
        float glint = 1.0 - smoothstep(0.0, 0.75, abs(dot(off, vec2(-n.y, n.x))));
        lit += (1.0 - lit) * delta * inversesqrt(0.05 + peak) * smoothstep(0.008, 0.075, hue) * (0.3 * wash * wash + (0.66 + 0.2 * glint) * bevel);
      }
    }
  }
  return lit;
}
`

/** Its shadow and the dark line around it, in place of as much of the lens's own shadow. */
const OUTSIDE = `
  if (!pre && uFaced > 0.5 && dist > -2.0 * uDevicePx) {
    float shade = uFaceCast.z * (1.0 - faceEdge(caster(local - vec2(0.0, uFaceCast.x * uCssPx)) / (uFaceCast.y * uCssPx)));
    float d = dist / uCssPx;
    if (d < 2.5 && uFaceLight.z > 0.0) {
      float e = 0.5 * uCssPx;
      vec2 n = normalize(vec2(shape(local + vec2(e, 0.0)) - dist, shape(local + vec2(0.0, e)) - dist) + 1e-6);
      shade += (1.0 - shade) * faceHairline(backdrop(toUv(uCenter + local), 0.0), n, d, uDevicePx / uCssPx, uFaceLight.zw);
    }
    outsideCol = mix(outsideCol, vec4(0.0, 0.0, 0.0, shade), uFaceMore.x);
  }
`

/** The face itself: what lies behind, pulled in at the rim, frosted and toned, and (where its light is its own) lit by a press. */
const BODY = `
  vec3 faceBody = vec3(0.0);
  if (!pre && uFaced > 0.5) {
    float e = 0.5 * uCssPx;
    vec2 n = normalize(vec2(shape(local + vec2(e, 0.0)) - shape(local - vec2(e, 0.0)), shape(local + vec2(0.0, e)) - shape(local - vec2(0.0, e))) + 1e-6);
    float halfMin = min(uHalf.x, uHalf.y);
    float pull = halfMin * uFaceBend.y * faceProfile(max(-dist, 0.0), clamp(uFaceBend.x * uCssPx, uCssPx, halfMin));
    faceBody = faceGlass(faceFrost(uCenter + local - n * pull, uFaceMore.y), local, n, dist);
    if (uFaceAim >= 0.0) {
      float faceL = max(faceLuma(faceBody), 1e-4);
      faceBody *= pow(faceL, 1.0 / (1.0 + glowAt)) / faceL;
      float white = uLight.w > 0.0 ? uLight.w * max(1.0 - length(local - uLight.xy) / max(uLight.z, 1e-3), 0.0) : 0.0;
      faceBody = mix(faceBody, vec3(1.0), min(white, 1.0));
    }
  }
`

/** On a dark page it goes under the lens's own light, on a light one over it. */
const UNDER = `  if (uFaced > 0.5 && uFaceAim < 0.0) glass = mix(glass, faceBody, uFaceMore.x);
`
const OVER = `  if (uFaced > 0.5 && uFaceAim >= 0.0) glass = mix(glass, faceBody, uFaceMore.x);
`

/** Where each goes: after these lines of the glass shader, or (`before`) ahead of them. */
const PLACES: readonly { at: string; part: string; before?: boolean }[] = [
  { at: 'void main() {\n', part: PARTS, before: true },
  { at: '  vec4 outsideCol = vec4(0.0, 0.0, 0.0, 1.0 - dim(1.0 - sh));\n', part: OUTSIDE },
  { at: '  if (mask <= 0.0 && !pre) {\n    outColor = outsideCol;\n    return;\n  }\n', part: BODY },
  {
    at: '  glass = mix(glass, mix(uColor, uBlobLook.rgb, own), frostCover * step(0.5, uTextured));\n',
    part: UNDER,
  },
  { at: '  vec4 col = mix(outsideCol, vec4(clamp(glass, 0.0, 1.0), 1.0), mask * cover);\n', part: OVER, before: true },
]

/** The glass shader with a face; it throws where the shader has changed under one of its places. */
export function withFace(glass: string): string {
  let made = glass
  for (const { at, part, before } of PLACES) {
    if (made.split(at).length !== 2) throw new Error(`face-shader: ${at.trim()}`)
    made = made.replace(at, () => (before === true ? part + at : at + part))
  }
  return made
}
