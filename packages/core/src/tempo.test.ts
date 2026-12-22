import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import { glassTempo, onGlassTempo, setGlassTempo, tempoOf } from './tempo.ts'

afterEach(() => {
  setGlassTempo('default')
})

describe('the page tempo', () => {
  it('is default until it is set, and quick once it is', () => {
    expect(glassTempo()).toBe('default')
    setGlassTempo('quick')
    expect(glassTempo()).toBe('quick')
    setGlassTempo('default')
    expect(glassTempo()).toBe('default')
  })

  it('tells every listener on each change, and none once it has stopped listening', () => {
    const a = vi.fn<() => void>()
    const b = vi.fn<() => void>()
    const stopA = onGlassTempo(() => {
      a()
    })
    onGlassTempo(() => {
      b()
    })
    setGlassTempo('quick')
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(1)
    stopA()
    setGlassTempo('default')
    expect(a).toHaveBeenCalledTimes(1)
    expect(b).toHaveBeenCalledTimes(2)
  })

  it("is a component's own tempo when it has one, else the page's", () => {
    expect(tempoOf()).toBe('default')
    expect(tempoOf('quick')).toBe('quick')
    setGlassTempo('quick')
    expect(tempoOf()).toBe('quick')
    expect(tempoOf('default')).toBe('default')
  })
})
