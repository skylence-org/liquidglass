import { describe, expect, it, vi } from 'vite-plus/test'

import { detectGlassTier, type GlassEnvironment } from './tier.ts'

/** A document whose canvas answers `getContext` with `answer`. */
function documentWith(answer: () => unknown): NonNullable<GlassEnvironment['document']> {
  const canvas = { getContext: vi.fn<() => unknown>(answer) }
  return { createElement: vi.fn<() => typeof canvas>(() => canvas) } as unknown as NonNullable<
    GlassEnvironment['document']
  >
}

const noPreference = () => ({ matches: false })

describe('detectGlassTier', () => {
  it('stays on css without a document (server rendering)', () => {
    expect(detectGlassTier({})).toBe('css')
  })

  it('stays on css when the user asks for reduced transparency or more contrast', () => {
    const createElement = vi.fn<() => never>()
    const document = { createElement } as unknown as NonNullable<GlassEnvironment['document']>
    expect(detectGlassTier({ document, matchMedia: () => ({ matches: true }) })).toBe('css')
    expect(createElement).not.toHaveBeenCalled()
  })

  it('stays on css when no WebGL2 context can be made', () => {
    expect(detectGlassTier({ document: documentWith(() => null), matchMedia: noPreference })).toBe('css')
  })

  it('stays on css when creating the context throws', () => {
    const document = documentWith(() => {
      throw new Error('blocked')
    })
    expect(detectGlassTier({ document, matchMedia: noPreference })).toBe('css')
  })

  it('uses webgl2 when a context can be made, and releases the probe context', () => {
    const loseContext = vi.fn<() => void>()
    const document = documentWith(() => ({ getExtension: () => ({ loseContext }) }))
    expect(detectGlassTier({ document, matchMedia: noPreference })).toBe('webgl2')
    expect(loseContext).toHaveBeenCalledOnce()
  })
})
