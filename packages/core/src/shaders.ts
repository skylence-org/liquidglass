/** The shaders of the webgl2 tier that are ours. The glass itself is glass-shader.ts. */

export const VERTEX = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0.0, 1.0); }
`

/**
 * Draws the part of the backdrop under the glass's canvas into a texture the canvas's size,
 * premultiplied and with its top row at v = 1: the picture of the page the glass shader reads.
 * Glass past the backdrop's visible part reads nothing there (the shader shows its surface colour).
 */
export const BLIT = `#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 size;
uniform float dpr;
uniform vec2 glassSize;
uniform vec4 window;
uniform vec4 visible;
out vec4 color;
void main() {
  vec2 g = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / dpr;
  vec2 uv = window.xy + g / glassSize * window.zw;
  if (uv.x < visible.x || uv.y < visible.y || uv.x > visible.x + visible.z || uv.y > visible.y + visible.w) {
    color = vec4(0.0);
    return;
  }
  vec4 c = texture(source, uv);
  color = vec4(c.rgb * c.a, c.a);
}
`
