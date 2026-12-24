import { describe, expect, it } from 'vite-plus/test'

import { piecesOf } from './swap-letters.ts'

const texts = (text: string): string[] => piecesOf(text).map((piece) => piece.text)

describe('what a text comes in by', () => {
  it('is its letters, each where it stands in the text, and no spaces', () => {
    expect(piecesOf('Go on')).toEqual([
      { text: 'G', at: 0 },
      { text: 'o', at: 1 },
      { text: 'o', at: 3 },
      { text: 'n', at: 4 },
    ])
    expect(piecesOf(' \n ')).toEqual([])
  })

  it('keeps an emoji and a letter with its marks whole', () => {
    expect(texts('👩‍👩‍👧e\u0301!')).toEqual(['👩‍👩‍👧', 'e\u0301', '!'])
  })

  it('is whole words where letters join, and letters beside them', () => {
    expect(texts('تم النسخ OK')).toEqual(['تم', 'النسخ', 'O', 'K'])
  })

  it('is letters in a script that runs right to left and does not join', () => {
    expect(texts('הועתק')).toHaveLength(5)
  })
})
