import { describe, expect, it, vi } from 'vite-plus/test'

import { detectGlassTier, PLAIN_QUERY } from './tier.ts'

/** A CSS.supports that knows exactly the given properties. */
const supports = (...known: string[]) => ({
  supports: vi.fn<(p: string, v: string) => boolean>((property) => known.includes(property)),
})
const chromium = () => supports('backdrop-filter')
const noPreference = () => ({ matches: false })

describe('detectGlassTier', () => {
  it('stays on css without a document (server rendering)', () => {
    expect(detectGlassTier({ CSS: chromium() })).toBe('css')
  })

  it('stays on css under reduced transparency, more contrast or forced colours', () => {
    const matchMedia = vi.fn<(q: string) => { matches: boolean }>(() => ({ matches: true }))
    expect(detectGlassTier({ document: {}, matchMedia, CSS: chromium() })).toBe('css')
    expect(matchMedia).toHaveBeenCalledWith(PLAIN_QUERY)
  })

  it('uses svg when backdrop-filter takes an SVG filter', () => {
    expect(detectGlassTier({ document: {}, matchMedia: noPreference, CSS: chromium() })).toBe('svg')
  })

  it('stays on css when it does not', () => {
    expect(detectGlassTier({ document: {}, matchMedia: noPreference, CSS: supports() })).toBe('css')
    expect(detectGlassTier({ document: {}, matchMedia: noPreference })).toBe('css')
  })

  it('stays on css in WebKit and Gecko, which accept the syntax but are not known to draw it', () => {
    const webkit = supports('backdrop-filter', '-webkit-backdrop-filter')
    const gecko = supports('backdrop-filter', '-moz-appearance')
    expect(detectGlassTier({ document: {}, matchMedia: noPreference, CSS: webkit })).toBe('css')
    expect(detectGlassTier({ document: {}, matchMedia: noPreference, CSS: gecko })).toBe('css')
  })
})
