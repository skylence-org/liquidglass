import { describe, expect, it } from 'vite-plus/test'

import { setter } from './uniforms.ts'

/** A program with one vec4 array of 4 (uDrops, as the shader has it) and one float: what the setter asks of the context. */
function fake(): { gl: WebGL2RenderingContext; sent: string[] } {
  const sent: string[] = []
  const uniforms = [
    { name: 'uDrops[0]', type: 35666, size: 4 },
    { name: 'uDropCount', type: 5126, size: 1 },
  ]
  const gl = {
    FLOAT: 5126,
    INT: 5124,
    SAMPLER_2D: 35678,
    FLOAT_VEC2: 35664,
    FLOAT_VEC3: 35665,
    FLOAT_VEC4: 35666,
    ACTIVE_UNIFORMS: 1,
    getProgramParameter: () => uniforms.length,
    getActiveUniform: (_p: unknown, i: number) => uniforms[i],
    getUniformLocation: (_p: unknown, name: string) => ({ name }),
    uniform1f: (at: { name: string }, v: number) => sent.push(`${at.name}=${v}`),
    uniform4fv: (at: { name: string }, v: number[]) => sent.push(`${at.name}=${v.join(',')}`),
  }
  return { gl: gl as unknown as WebGL2RenderingContext, sent }
}

describe('the uniforms of a program', () => {
  it('sets each element of an array where it lies (the droplets of the field, uDrops[2])', () => {
    const { gl, sent } = fake()
    const { put } = setter(gl, {})
    put('uDrops[0]', 1, 2, 3, 4)
    put('uDrops[2]', 5, 6, 7, 8)
    expect(sent).toEqual(['uDrops[0]=1,2,3,4', 'uDrops[2]=5,6,7,8'])
  })

  it('still takes an array by its own name for its first element, and sets only what changed', () => {
    const { gl, sent } = fake()
    const { put } = setter(gl, {})
    put('uDrops', 1, 2, 3, 4)
    put('uDrops', 1, 2, 3, 4)
    put('uDropCount', 3)
    put('uDropCount', 3)
    expect(sent).toEqual(['uDrops=1,2,3,4', 'uDropCount=3'])
  })
})
