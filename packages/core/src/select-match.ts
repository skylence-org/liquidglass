/** What typing in a select's search field finds: whether a text holds it, and where. No DOM. */

import { fold } from './search-model.ts'

/** A piece of a text, and whether it is what was typed. */
export type Piece = { text: string; match: boolean }

/** Folded a letter (with the accents on it) at a time, so that each folded character knows the letter it came from. */
function letters(text: string): { all: string[]; folded: string; from: number[] } {
  const all = text.match(/\P{M}\p{M}*|\p{M}+/gu) ?? []
  const from: number[] = []
  let folded = ''
  for (const [index, letter] of all.entries()) {
    const plain = fold(letter)
    folded += plain
    for (let unit = 0; unit < plain.length; unit += 1) from.push(index)
  }
  return { all, folded, from }
}

/** Whether nothing is typed, as far as finding goes: only spaces, or an accent waiting for its letter. */
export function isBlank(typed: string): boolean {
  return letters(typed.trim()).folded === ''
}

/** `text` cut where `typed` is in it, case and accents aside (`fold`), or null when it is not. */
export function piecesOf(text: string, typed: string): Piece[] | null {
  const { folded: needle } = letters(typed.trim())
  const { all, folded, from } = letters(text)
  if (needle === '' || !folded.includes(needle)) return null
  const found = all.map(() => false)
  for (let at = folded.indexOf(needle); at >= 0; at = folded.indexOf(needle, at + needle.length))
    found.fill(true, from[at], (from[at + needle.length - 1] ?? 0) + 1)
  const pieces: Piece[] = []
  for (const [index, letter] of all.entries()) {
    const last = pieces.at(-1)
    const match = found[index] === true
    if (last?.match === match) last.text += letter
    else pieces.push({ text: letter, match })
  }
  return pieces
}
