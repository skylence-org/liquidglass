import { describe, expect, it } from 'vite-plus/test'

import { isBlank, piecesOf } from './select-match.ts'

/** The pieces as one text, what matched in brackets. */
const cut = (text: string, typed: string): string | null =>
  piecesOf(text, typed)
    ?.map((piece) => (piece.match ? `[${piece.text}]` : piece.text))
    .join('') ?? null

describe('what typing in a select finds', () => {
  it('is anywhere in the text, every time it is there', () => {
    expect(cut('Ankara', 'an')).toBe('[An]kara')
    expect(cut('Ankara', 'ka')).toBe('An[ka]ra')
    expect(cut('Banana', 'an')).toBe('B[anan]a')
    expect(cut('Ankara', 'x')).toBeNull()
  })

  it('is found without its case or accents, in either text', () => {
    expect(cut('Türkiye', 'tur')).toBe('[Tür]kiye')
    expect(cut('İzmir', 'iz')).toBe('[İz]mir')
    expect(cut('Diyarbakır', 'kir')).toBe('Diyarba[kır]')
    expect(cut('Sao Paulo', 'SÃO')).toBe('[Sao] Paulo')
  })

  it('takes whole letters: an accent of its own, a letter that folds to two, one outside the first plane', () => {
    expect(cut('Cafe\u0301 au lait', 'cafe')).toBe('[Cafe\u0301] au lait')
    expect(cut('\uFB01n', 'f')).toBe('[\uFB01]n')
    expect(cut('😀 smile', 'sm')).toBe('😀 [sm]ile')
  })

  it('leaves the spaces round it out, and is blank when nothing else is left', () => {
    expect(cut('New York', ' york ')).toBe('New [York]')
    expect(isBlank('  ')).toBe(true)
    expect(isBlank('\u0301')).toBe(true)
    expect(isBlank(' a')).toBe(false)
  })
})
