/**
 * The programs of the webgl2 tier's renderer (webgl.ts), and their uniforms: set by name, and only
 * when their value has changed.
 */

import type { Put } from './look.ts'
import { VERTEX } from './shaders.ts'

/**
 * A program, and what sets its uniforms by name: only those whose value changed since they were
 * last set (a uniform keeps its value in its program, whichever glass it was set for).
 */
export type Program = { program: WebGLProgram } & Setter

/** Sets uniforms by name (`put`); `resend` makes the next value of each one sent, changed or not. */
type Setter = { put: Put; resend(): void }

/** One uniform: where it is, whether it takes an integer, and the value it was last given. */
type Slot = { at: WebGLUniformLocation; int: boolean; value: number[] }

/** The components of each type of uniform the shaders use; a sampler takes its texture unit. */
function componentsOf(gl: WebGL2RenderingContext, type: number): number {
  if (type === gl.FLOAT || type === gl.INT || type === gl.SAMPLER_2D) return 1
  if (type === gl.FLOAT_VEC2) return 2
  if (type === gl.FLOAT_VEC3) return 3
  return type === gl.FLOAT_VEC4 ? 4 : 0
}

/** The program's active uniforms, by name (an array by its own name: its first element, and each element as `name[i]`). */
function slotsOf(gl: WebGL2RenderingContext, p: WebGLProgram): Map<string, Slot> {
  const slots = new Map<string, Slot>()
  const count = Number(gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS))
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(p, i)
    const components = info === null ? 0 : componentsOf(gl, info.type)
    if (info === null || components === 0) continue
    const name = info.name.replace(/\[0\]$/u, '')
    const at = gl.getUniformLocation(p, name)
    if (at === null) continue
    const int = info.type !== gl.FLOAT && components === 1
    // NaN: never set yet, so the first value is set whatever it is. (An array of numbers, kept and
    // given to the GPU each time: nothing is made to set it.)
    const fresh = (): number[] => Array.from({ length: components }, () => Number.NaN)
    slots.set(name, { at, int, value: fresh() })
    // An array's elements one by one (uDrops[2]): each has a place of its own.
    for (let k = 0; info.size > 1 && k < info.size; k++) {
      const element = `${name}[${k}]`
      const place = gl.getUniformLocation(p, element)
      if (place !== null) slots.set(element, { at: place, int, value: fresh() })
    }
  }
  return slots
}

/**
 * What sets a program's uniforms (the program in use): a value the uniform already has is not set
 * again. (Compared as given, not as the GPU keeps it, a 32-bit float: a value that changes is
 * sent as it is, as it always was.)
 */
export function setter(gl: WebGL2RenderingContext, linked: WebGLProgram): Setter {
  const slots = slotsOf(gl, linked)
  const resend = (): void => {
    for (const slot of slots.values()) slot.value[0] = Number.NaN
  }
  const put: Put = (name, a, b = 0, c = 0, d = 0) => {
    const slot = slots.get(name)
    if (slot === undefined) return
    const { at, value } = slot
    const n = value.length
    if (value[0] === a && (n < 2 || value[1] === b) && (n < 3 || value[2] === c) && (n < 4 || value[3] === d)) return
    value[0] = a
    if (n === 1) {
      if (slot.int) gl.uniform1i(at, a)
      else gl.uniform1f(at, a)
      return
    }
    value[1] = b
    if (n > 2) value[2] = c
    if (n > 3) value[3] = d
    if (n === 2) gl.uniform2fv(at, value)
    else if (n === 3) gl.uniform3fv(at, value)
    else gl.uniform4fv(at, value)
  }
  return { put, resend }
}

/** A program, or null where it does not compile. */
export const program = (gl: WebGL2RenderingContext, fragment: string): Program | null => begin(gl, fragment)()

/** Starts a program: the browser compiles it beside the page. What is returned waits for it, and gives it. */
export function begin(gl: WebGL2RenderingContext, fragment: string): () => Program | null {
  const p = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)
    if (shader === null) return () => null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(p, shader)
  }
  gl.bindAttribLocation(p, 0, 'a')
  gl.linkProgram(p)
  return () => (gl.getProgramParameter(p, gl.LINK_STATUS) === true ? { program: p, ...setter(gl, p) } : null)
}
