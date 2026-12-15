/** Shaders of the webgl2 tier. Rows run from the top in every pass but the last: row 0 of a texture is the top of the picture. */

export const VERTEX = `#version 300 es
in vec2 position;
void main() { gl_Position = vec4(position, 0.0, 1.0); }`

export const SAMPLE = `#version 300 es
precision highp float;
uniform sampler2D backdrop;
uniform sampler2D displacement;
uniform float pad;
uniform float dpr;
uniform vec2 glassSize;
uniform vec4 window;
uniform vec4 visible;
uniform float refraction;
out vec4 color;
void main() {
  vec2 g = (gl_FragCoord.xy - vec2(pad)) / dpr;
  vec2 offset = vec2(0.0);
  if (g.x >= 0.0 && g.y >= 0.0 && g.x < glassSize.x && g.y < glassSize.y) {
    vec2 m = texture(displacement, g / glassSize).rg;
    offset = (m * 255.0 - 128.0) / 127.0 * refraction;
  }
  vec2 uv = window.xy + (g + offset) / glassSize * window.zw;
  if (uv.x < visible.x || uv.y < visible.y || uv.x > visible.x + visible.z || uv.y > visible.y + visible.w) {
    color = vec4(0.0);
    return;
  }
  vec4 c = texture(backdrop, uv);
  color = vec4(c.rgb * c.a, c.a);
}`

export const BLUR = `#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 sourceSize;
uniform float sigma;
uniform float pad;
uniform vec2 outputSize;
uniform float last;
uniform float saturation;
out vec4 color;
vec4 blurred(vec2 p, vec2 direction) {
  if (sigma < 0.5) return texture(source, p / sourceSize);
  int radius = int(ceil(sigma * 3.0));
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -radius; i <= radius; i++) {
    float w = exp(-float(i * i) / (2.0 * sigma * sigma));
    sum += texture(source, (p + direction * float(i)) / sourceSize) * w;
    total += w;
  }
  return sum / total;
}
void main() {
  if (last < 0.5) {
    color = blurred(gl_FragCoord.xy, vec2(1.0, 0.0));
    return;
  }
  // The last pass writes the canvas, whose rows run from the bottom: flip, and crop the padding.
  vec2 p = vec2(gl_FragCoord.x, outputSize.y - gl_FragCoord.y) + vec2(pad);
  vec4 c = blurred(p, vec2(0.0, 1.0));
  float s = saturation;
  mat3 saturate = mat3(
    0.213 + 0.787 * s, 0.213 - 0.213 * s, 0.213 - 0.213 * s,
    0.715 - 0.715 * s, 0.715 + 0.285 * s, 0.715 - 0.715 * s,
    0.072 - 0.072 * s, 0.072 - 0.072 * s, 0.072 + 0.928 * s
  );
  color = vec4(clamp(saturate * c.rgb, 0.0, c.a), c.a);
}`
