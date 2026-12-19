import { describe, expect, it } from 'vite-plus/test'

import { matchLabel, stepTo, Typeahead } from './menu-nav.ts'

describe('stepTo', () => {
  it('steps down and up, and starts from the first or the last when nothing has focus', () => {
    expect(stepTo('ArrowDown', 0, 3, true)).toBe(1)
    expect(stepTo('ArrowUp', 2, 3, true)).toBe(1)
    expect(stepTo('ArrowDown', -1, 3, true)).toBe(0)
    expect(stepTo('ArrowUp', -1, 3, true)).toBe(2)
  })

  it('goes to the ends with Home and End', () => {
    expect(stepTo('Home', 2, 3, false)).toBe(0)
    expect(stepTo('End', 0, 3, false)).toBe(2)
  })

  it('goes round at the ends with loop, and stays at the end without', () => {
    expect(stepTo('ArrowDown', 2, 3, true)).toBe(0)
    expect(stepTo('ArrowUp', 0, 3, true)).toBe(2)
    expect(stepTo('ArrowDown', 2, 3, false)).toBe(2)
    expect(stepTo('ArrowUp', 0, 3, false)).toBe(0)
  })

  it('leaves other keys, and a list with nothing in it, alone', () => {
    expect(stepTo('a', 0, 3, true)).toBe(-1)
    expect(stepTo('ArrowDown', 0, 0, true)).toBe(-1)
  })
})

describe('Typeahead', () => {
  it('joins characters typed close together and starts again after a pause', () => {
    const typed = new Typeahead(500)
    expect(typed.push('c', 0)).toBe('c')
    expect(typed.push('o', 300)).toBe('co')
    expect(typed.push('p', 700)).toBe('cop')
    expect(typed.push('d', 1500)).toBe('d')
    typed.reset()
    expect(typed.push('x', 1600)).toBe('x')
  })
})

describe('matchLabel', () => {
  const labels = ['Copy', 'Cut', 'Paste', 'Print', 'Delete']

  it('finds the next item that starts with a letter, round the list', () => {
    expect(matchLabel(labels, -1, 'p')).toBe(2)
    expect(matchLabel(labels, 2, 'p')).toBe(3)
    expect(matchLabel(labels, 3, 'p')).toBe(2)
    expect(matchLabel(labels, 0, 'c')).toBe(1)
  })

  it('cycles on one letter typed again and again', () => {
    expect(matchLabel(labels, 2, 'pp')).toBe(3)
    expect(matchLabel(labels, 3, 'ppp')).toBe(2)
  })

  it('keeps the current item while more letters still start it, and finds the first otherwise', () => {
    expect(matchLabel(labels, 3, 'pr')).toBe(3)
    expect(matchLabel(labels, 0, 'pr')).toBe(3)
    expect(matchLabel(labels, 0, 'cu')).toBe(1)
  })

  it('is not case sensitive, and finds nothing for words that start nothing', () => {
    expect(matchLabel(labels, -1, 'DEL')).toBe(4)
    expect(matchLabel(labels, 0, 'zz')).toBe(-1)
    expect(matchLabel([], 0, 'a')).toBe(-1)
  })
})
