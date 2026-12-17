/**
 * A pass of a page effect's own on the webgl2 tier's one renderer (webgl.ts), as the controls'
 * pass is (control.ts), in the same context and on the same surface (core's `surfaces`, reached
 * through hook.ts). Every bit of state such a pass touches is put back after it, so
 * the glass draws on as if it had not run.
 */

import type { Internal } from '../internal.ts'
import type { Surface } from '../surface.ts'
import type { Renderer } from '../webgl.ts'

const four = (value: unknown): number[] =>
  value instanceof Int32Array || value instanceof Float32Array ? [...value] : [0, 0, 0, 0]

/**
 * Runs `draw` on the context and surface of `renderer`, the renderer of `doc` (canvas.ts,
 * acquire), then puts back the program, vertex array, array buffer, active texture unit and unit
 * 0's texture, framebuffer, viewport, scissor, clear colour and blend. Null while the context is lost.
 */
export function borrow<T>(
  surfaces: Internal['surfaces'],
  doc: Document,
  renderer: Renderer,
  draw: (gl: WebGL2RenderingContext, surface: Surface) => T,
): T | null {
  const found = surfaces.get(doc)
  if (renderer.lost || found === undefined) return null
  const { gl, surface } = found
  const active = Number(gl.getParameter(gl.ACTIVE_TEXTURE))
  gl.activeTexture(gl.TEXTURE0)
  const used: unknown = gl.getParameter(gl.CURRENT_PROGRAM)
  const vertices: unknown = gl.getParameter(gl.VERTEX_ARRAY_BINDING)
  const buffer: unknown = gl.getParameter(gl.ARRAY_BUFFER_BINDING)
  const texture: unknown = gl.getParameter(gl.TEXTURE_BINDING_2D)
  const framebuffer: unknown = gl.getParameter(gl.FRAMEBUFFER_BINDING)
  const [vx = 0, vy = 0, vw = 0, vh = 0] = four(gl.getParameter(gl.VIEWPORT))
  const [sx = 0, sy = 0, sw = 0, sh = 0] = four(gl.getParameter(gl.SCISSOR_BOX))
  const [r = 0, g = 0, b = 0, a = 0] = four(gl.getParameter(gl.COLOR_CLEAR_VALUE))
  const scissor = gl.isEnabled(gl.SCISSOR_TEST)
  const blend = gl.isEnabled(gl.BLEND)
  try {
    return draw(gl, surface)
  } finally {
    gl.useProgram(used instanceof WebGLProgram ? used : null)
    gl.bindVertexArray(vertices instanceof WebGLVertexArrayObject ? vertices : null)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer instanceof WebGLBuffer ? buffer : null)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture instanceof WebGLTexture ? texture : null)
    gl.activeTexture(active)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer instanceof WebGLFramebuffer ? framebuffer : null)
    gl.viewport(vx, vy, vw, vh)
    gl.scissor(sx, sy, sw, sh)
    if (scissor) gl.enable(gl.SCISSOR_TEST)
    else gl.disable(gl.SCISSOR_TEST)
    if (blend) gl.enable(gl.BLEND)
    else gl.disable(gl.BLEND)
    gl.clearColor(r, g, b, a)
  }
}
