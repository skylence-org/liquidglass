import { describe, expect, it } from 'vite-plus/test'

import { FRAGMENT } from './glass-shader.ts'
import { tabBarFragment } from './tab-bar-shader.ts'

const lines = (source: string): string[] => source.split('\n').map((line) => line.trim())

describe('tabBarFragment', () => {
  it('finds its places in the glass shader, which stays as it was copied', () => {
    const before = FRAGMENT
    expect(() => tabBarFragment()).not.toThrow()
    expect(FRAGMENT).toBe(before)
    expect(FRAGMENT).not.toContain('uTab;')
  })

  it('is the glass shader with a few lines changed and the lens added', () => {
    const now = new Set(lines(tabBarFragment()))
    const gone = lines(FRAGMENT).filter((line) => !now.has(line))
    expect(gone.length).toBeLessThanOrEqual(6)
  })

  it.each(['uTab', 'uBar', 'uBarBox', 'uPill', 'uPillColor'])('declares and reads %s', (name) => {
    expect(tabBarFragment().match(new RegExp(`\\b${name}\\b`, 'gu'))?.length).toBeGreaterThanOrEqual(2)
  })
})
