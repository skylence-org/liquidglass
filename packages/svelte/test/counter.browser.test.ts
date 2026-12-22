import { hydrate, unmount } from 'svelte'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassCounter } from '../src/index.ts'
import { cleanup, frames, must, onClock, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
afterEach(async () => {
  await cleanup()
  vi.restoreAllMocks()
})

const reel = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-counter]'))
const columns = (): HTMLElement[] => [...reel().querySelectorAll<HTMLElement>('[data-reel="col"]')]

/** The digit of a column the eye sees: the one most opaque. */
const seen = (col: HTMLElement): string => {
  let top = { digit: '', opacity: -1 }
  for (const cell of col.querySelectorAll<HTMLElement>('[data-reel="digit"]')) {
    const opacity = Number(cell.style.opacity)
    if (opacity > top.opacity) top = { digit: cell.textContent, opacity }
  }
  return top.digit
}
/** The number the drums show: in each column the digit seen, and the separators between. */
const shown = (): string =>
  [...reel().children]
    .map((part) => (part instanceof HTMLElement && part.dataset['reel'] === 'col' ? seen(part) : part.textContent))
    .join('')
/** The text a screen reader gets. */
const spoken = (): string | null => document.querySelector('[data-glass-counter-text]')?.textContent ?? null

describe('GlassCounter', () => {
  it('shows the number on drums, in the language and format it is given', async () => {
    render(GlassCounter, { value: 1234.5, locales: 'en-US', format: { minimumFractionDigits: 2 } })
    await frames()
    expect(columns()).toHaveLength(6)
    expect(shown()).toBe('1,234.50')
    expect(spoken()).toBe('1,234.50')
  })

  for (const { follow, passes, way } of [
    { follow: false, passes: true, way: 'always onward' },
    { follow: true, passes: false, way: 'the way it went with follow' },
  ])
    it(`rolls to a new value, read out at once: ${way}`, async () => {
      const props = reactive({ value: 5, follow })
      render(GlassCounter, props)
      await frames()
      const by = onClock()
      try {
        props.value = 4
        const digits = new Set<string>()
        await by.until(() => {
          digits.add(shown())
          return `${shown()} ${spoken()}` === '4 4'
        })
        expect(digits.has('9')).toBe(passes)
      } finally {
        by.stop()
      }
    })

  it('new options make the drums again, an object that says the same does not', async () => {
    const props = reactive({ value: 1500, locales: 'en-US', format: { useGrouping: true } })
    render(GlassCounter, props)
    await frames()
    const [before] = columns()
    props.format = { useGrouping: true }
    await frames()
    expect(columns()[0]).toBe(before)
    props.locales = 'de-DE'
    await frames()
    expect(shown()).toBe('1.500')
    expect(spoken()).toBe('1.500')
  })

  it('hydrates without a word when the browser writes the number in another language than the server did', async () => {
    const warned = vi.spyOn(console, 'warn')
    const failed = vi.spyOn(console, 'error')
    const box = document.createElement('div')
    // What svelte/server renders for { value: 1500, locales: 'en-US' } (server.ssr.test.ts holds it to that).
    box.innerHTML =
      '<!--[--><span data-glass-counter-field=""><span data-glass-counter="" aria-hidden="true">1,500</span><span data-glass-counter-text="">1,500</span></span><!--]-->'
    document.body.append(box)
    const made = hydrate(GlassCounter, { target: box, props: { value: 1500, locales: 'de-DE' } })
    await frames()
    expect(shown()).toBe('1.500')
    expect(spoken()).toBe('1.500')
    expect(warned).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
    await unmount(made)
    box.remove()
  })

  it('stops its drums when it unmounts', async () => {
    render(GlassCounter, { value: 3 })
    await frames()
    const element = reel()
    await cleanup()
    expect(element.querySelector('[data-reel]')).toBeNull()
  })
})
