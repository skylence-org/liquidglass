import { describe, expect, it } from 'vite-plus/test'

import { groupOptions } from './select-groups.ts'

type Option = { value: string; group?: string | undefined }

describe('options that name a group', () => {
  it('stand under it, where its first one is, also when they are not next to each other', () => {
    const [any, izmir, berlin, ankara] = [
      { value: 'any' },
      { value: 'izmir', group: 'Türkiye' },
      { value: 'berlin', group: 'Germany' },
      { value: 'ankara', group: 'Türkiye' },
    ]
    expect(groupOptions<Option>([any, izmir, berlin, ankara])).toEqual([
      any,
      { label: 'Türkiye', options: [izmir, ankara] },
      { label: 'Germany', options: [berlin] },
    ])
  })

  it('leaves options without one, and groups that are written out, as they are', () => {
    const entries = [{ value: 'a' }, { value: 'b', group: '' }, { value: 'c', group: undefined }]
    const written = { label: 'Guests', options: [{ value: 'd' }] }
    expect(groupOptions<Option>([...entries, written])).toEqual([...entries, written])
  })
})
