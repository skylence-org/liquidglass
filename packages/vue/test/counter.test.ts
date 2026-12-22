import { createSSRApp, h, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassCounter } from '../src/index.ts'
import { cleanup, frames, mount, must, onClock, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
afterEach(() => {
  cleanup()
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
    await mount(() => h(GlassCounter, { value: 1234.5, locales: 'en-US', format: { minimumFractionDigits: 2 } }))
    expect(columns()).toHaveLength(6)
    expect(shown()).toBe('1,234.50')
    expect(spoken()).toBe('1,234.50')
  })

  for (const { follow, passes, way } of [
    { follow: false, passes: true, way: 'always onward' },
    { follow: true, passes: false, way: 'the way it went with follow' },
  ])
    it(`rolls to a new value, read out at once: ${way}`, async () => {
      const value = ref(5)
      await mount(() => h(GlassCounter, { value: value.value, follow }))
      const by = onClock()
      try {
        value.value = 4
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
    const locales = ref('en-US')
    const other = ref('a')
    await mount(() =>
      h(GlassCounter, { value: 1500, locales: locales.value, format: { useGrouping: true }, title: other.value }),
    )
    const before = columns()[0]
    other.value = 'b'
    await frames()
    expect(columns()[0]).toBe(before)
    locales.value = 'de-DE'
    await frames()
    expect(shown()).toBe('1.500')
    expect(spoken()).toBe('1.500')
  })

  it('hydrates without a word when the browser writes the number in another language than the server did', async () => {
    const warned = vi.spyOn(console, 'warn')
    const failed = vi.spyOn(console, 'error')
    const box = document.createElement('div')
    box.innerHTML = await renderToString(h(GlassCounter, { value: 1500, locales: 'en-US' }))
    expect(box.textContent).toBe('1,5001,500')
    document.body.append(box)
    const app = createSSRApp({ render: () => h(GlassCounter, { value: 1500, locales: 'de-DE' }) })
    app.mount(box)
    await frames()
    expect(shown()).toBe('1.500')
    expect(spoken()).toBe('1.500')
    expect(warned).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
    app.unmount()
    box.remove()
  })

  it('stops its drums when it unmounts', async () => {
    const page = await mount(() => h(GlassCounter, { value: 3 }))
    const element = reel()
    unmount()
    expect(page.innerHTML).toBe('')
    expect(element.querySelector('[data-reel]')).toBeNull()
  })
})
