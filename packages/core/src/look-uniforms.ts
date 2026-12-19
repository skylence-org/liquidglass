import { writeLook, type LookInput, type Uniform } from './look.ts'

/** The glass shader's uniforms for one glass, by name (what writeLook gives). */
export function lookUniforms(input: LookInput): Record<string, Uniform> {
  const values: Record<string, Uniform> = {}
  writeLook(input, (name, a, b, c, d) => {
    values[name] = b === undefined ? a : [a, b, c, d].filter((v): v is number => v !== undefined)
  })
  return values
}
