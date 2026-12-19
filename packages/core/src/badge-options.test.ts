import { describe, expect, it } from 'vite-plus/test'

import { badgeAttributes, badgeHidden, badgeText, countText, variantOf } from './badge-options.ts'

const of = (options: Parameters<typeof badgeAttributes>[0]): Record<string, string | null> =>
  Object.fromEntries(badgeAttributes(options))

describe('badge options', () => {
  it('reads the variant from what it is given', () => {
    expect(variantOf({ count: 3 })).toBe('count')
    expect(variantOf({ label: 'New' })).toBe('label')
    expect(variantOf({})).toBe('dot')
    expect(variantOf({ label: 'New', count: 3 })).toBe('count')
    expect(variantOf({ label: 'New', count: 3, variant: 'label' })).toBe('label')
  })

  it('shows a count whole, and over the most as "99+"', () => {
    expect(countText(7)).toBe('7')
    expect(countText(99)).toBe('99')
    expect(countText(100)).toBe('99+')
    expect(countText(10, 9)).toBe('9+')
    expect(countText(9, 9)).toBe('9')
    expect(countText(2.9)).toBe('2')
    expect(countText(-4)).toBe('0')
    expect(countText(Number.NaN)).toBe('0')
  })

  it('has the text of its variant: a label, a count, nothing for a dot', () => {
    expect(badgeText({ label: 'New' })).toBe('New')
    expect(badgeText({ count: 120, max: 99 })).toBe('99+')
    expect(badgeText({ variant: 'dot', label: 'New' })).toBe('')
  })

  it('has the role, the name and the visibility of its options as attributes', () => {
    expect(of({ count: 3, announce: true })).toEqual({
      role: 'status',
      'aria-label': null,
      'aria-hidden': null,
      hidden: null,
    })
    expect(of({ count: 3, ariaLabel: '3 unread' })).toEqual({
      role: 'img',
      'aria-label': '3 unread',
      'aria-hidden': null,
      hidden: null,
    })
    expect(of({})).toEqual({ role: null, 'aria-label': null, 'aria-hidden': 'true', hidden: null })
    expect(of({ ariaLabel: '' })).toEqual({ role: null, 'aria-label': null, 'aria-hidden': 'true', hidden: null })
    expect(of({ count: 0, hideZero: true })).toMatchObject({ hidden: '' })
  })

  it('is hidden by a count of nothing, only where that was asked', () => {
    expect(badgeHidden({ count: 0, hideZero: true })).toBe(true)
    expect(badgeHidden({ count: -2, hideZero: true })).toBe(true)
    expect(badgeHidden({ count: 0 })).toBe(false)
    expect(badgeHidden({ count: 1, hideZero: true })).toBe(false)
    expect(badgeHidden({ label: 'New', hideZero: true })).toBe(false)
  })
})
