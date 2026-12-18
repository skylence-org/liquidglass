import type { Page } from '@playwright/test'

import type { EffectsWindow } from './page-effects.ts'

type StateWindow = EffectsWindow & { ids?: Map<object, number> }

/** Every bit of the renderer's GL state a lean's pass touches, or that it could disturb, as numbers (objects by the order they were first seen). */
export const stateOf = (page: Page): Promise<Record<string, unknown>> =>
  page.evaluate(() => {
    const w = window as unknown as StateWindow
    const gl = w.gl
    if (gl === undefined) throw new Error('no context')
    const ids = (w.ids ??= new Map())
    const id = (value: unknown): number | null => {
      if (typeof value !== 'object' || value === null) return null
      let n = ids.get(value)
      if (n === undefined) {
        n = ids.size + 1
        ids.set(value, n)
      }
      return n
    }
    // Runs in the page: it cannot be taken out of it.
    // oxlint-disable-next-line unicorn/consistent-function-scoping
    const list = (value: unknown): unknown[] =>
      value instanceof Int32Array || value instanceof Float32Array
        ? [...value]
        : Array.isArray(value)
          ? (value as unknown[])
          : []
    const active = Number(gl.getParameter(gl.ACTIVE_TEXTURE))
    const units = [0, 1, 2, 3].map((unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      return id(gl.getParameter(gl.TEXTURE_BINDING_2D))
    })
    gl.activeTexture(active)
    return {
      program: id(gl.getParameter(gl.CURRENT_PROGRAM)),
      vertexArray: id(gl.getParameter(gl.VERTEX_ARRAY_BINDING)),
      arrayBuffer: id(gl.getParameter(gl.ARRAY_BUFFER_BINDING)),
      framebuffer: id(gl.getParameter(gl.FRAMEBUFFER_BINDING)),
      active,
      units,
      viewport: list(gl.getParameter(gl.VIEWPORT)),
      scissorBox: list(gl.getParameter(gl.SCISSOR_BOX)),
      scissor: gl.isEnabled(gl.SCISSOR_TEST),
      clear: list(gl.getParameter(gl.COLOR_CLEAR_VALUE)),
      blend: gl.isEnabled(gl.BLEND),
      depth: gl.isEnabled(gl.DEPTH_TEST),
      mask: list(gl.getParameter(gl.COLOR_WRITEMASK)),
      flipY: gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as unknown,
      premultiply: gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as unknown,
    }
  })
