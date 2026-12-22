import { afterEach, describe, expect, it } from 'vite-plus/test'

import { createBadge } from './badge.ts'

const elements: HTMLElement[] = []
function span(html: string): HTMLElement {
  const element = document.createElement('span')
  element.innerHTML = html
  document.body.append(element)
  elements.push(element)
  return element
}
afterEach(() => {
  for (const element of elements.splice(0)) element.remove()
})

/** The texts in the badge that assistive technology reads. */
const read = (element: HTMLElement): (string | null)[] =>
  [...element.children]
    .filter((child) => child.getAttribute('aria-hidden') !== 'true')
    .map((child) => child.textContent)

describe('createBadge and the text of its element', () => {
  it('leaves a text it found as it was, and finds it again when the badge is made again', () => {
    const own = '<span data-glass-badge-text="">New</span>'
    const element = span(own)
    createBadge(element, { label: 'New', tier: 'css' }).destroy()
    expect(element.innerHTML).toBe(own)
    const again = createBadge(element, { label: 'New', tier: 'css' })
    expect(read(element)).toEqual(['New'])
    again.destroy()
    expect(element.innerHTML).toBe(own)
  })

  it('takes a text it made itself out again', () => {
    const element = span('')
    const badge = createBadge(element, { label: 'New', tier: 'css' })
    expect(read(element)).toEqual(['New'])
    badge.destroy()
    expect(element.innerHTML).toBe('')
  })
})
