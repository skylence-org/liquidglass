/** The shaders of the webgl2 tier that are ours. The glass itself is glass-shader.ts. */

/**
 * The glass shader, which can draw a part of its canvas alone (lens-part.ts): `uPart` is where the part's lower left corner
 * is on the whole canvas, in device px, and every pixel is worked out for its place there. 0 (never set): the whole.
 */
export const inParts = (glass: string): string =>
  glass
    .replaceAll('gl_FragCoord', '(gl_FragCoord + uPart)')
    .replace('out vec4 outColor;', 'uniform vec4 uPart;\nout vec4 outColor;')

export const VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`

/**
 * Draws a part of the backdrop (the one under the glass's canvas, or around it) into a picture,
 * premultiplied and with its top row at v = 1: the pictures of the page the glass shader reads.
 * Past the backdrop's visible part the picture is empty (the shader shows its surface colour).
 */
export const BLIT = `#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 size;
uniform float scale;
uniform vec2 regionSize;
uniform vec4 window;
uniform vec4 visible;
out vec4 color;
void main() {
  vec2 g = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / scale;
  vec2 uv = window.xy + g / regionSize * window.zw;
  if (uv.x < visible.x || uv.y < visible.y || uv.x > visible.x + visible.z || uv.y > visible.y + visible.w) {
    color = vec4(0.0);
    return;
  }
  vec4 c = texture(source, uv);
  color = vec4(c.rgb * c.a, c.a);
}
`
