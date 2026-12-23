import { createSignal } from 'solid-js'
import { hydrate } from 'solid-js/web'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassCounter } from '../src/index.ts'
import { cleanup, frames, loadGlassCss, mount, must, onClock, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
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
    await mount(() => <GlassCounter value={1234.5} locales="en-US" format={{ minimumFractionDigits: 2 }} />)
    expect(columns()).toHaveLength(6)
    expect(shown()).toBe('1,234.50')
    expect(spoken()).toBe('1,234.50')
  })

  for (const { follow, passes, way } of [
    { follow: false, passes: true, way: 'always onward' },
    { follow: true, passes: false, way: 'the way it went with follow' },
  ])
    it(`rolls to a new value, read out at once: ${way}`, async () => {
      const [value, setValue] = createSignal(5)
      await mount(() => <GlassCounter value={value()} follow={follow} />)
      const by = onClock()
      try {
        setValue(4)
        expect(spoken()).toBe('4')
        const digits = new Set<string>()
        await by.until(() => {
          digits.add(shown())
          return shown() === '4'
        })
        expect(digits.has('9')).toBe(passes)
      } finally {
        by.stop()
      }
    })

  it('new options make the drums again, an object that says the same does not', async () => {
    const [locales, setLocales] = createSignal('en-US')
    const [grouping, setGrouping] = createSignal<{ useGrouping: boolean }>({ useGrouping: true })
    await mount(() => <GlassCounter value={1500} locales={new Intl.Locale(locales())} format={grouping()} />)
    const [before] = columns()
    setGrouping({ useGrouping: true })
    expect(columns()[0]).toBe(before)
    setLocales('de-DE')
    expect(shown()).toBe('1.500')
    expect(spoken()).toBe('1.500')
  })

  it('hydrates without a word when the browser writes the number in another language than the server did', async () => {
    const warned = vi.spyOn(console, 'warn')
    const failed = vi.spyOn(console, 'error')
    Object.assign(window, { _$HY: { events: [], completed: new WeakSet(), r: {} } })
    const box = document.createElement('div')
    // What the server renders for { value: 1500, locales: 'en-US' }.
    box.innerHTML =
      '<span data-hk="00" data-glass-counter-field=""><span data-glass-counter="" aria-hidden="true">1,500</span><span data-glass-counter-text="">1,500</span></span>'
    document.body.append(box)
    const server = box.firstElementChild
    const [value, setValue] = createSignal(1500)
    const dispose = hydrate(() => <GlassCounter value={value()} locales="de-DE" />, box)
    await frames()
    expect(box.firstElementChild).toBe(server)
    expect(shown()).toBe('1.500')
    expect(spoken()).toBe('1.500')
    setValue(1600)
    expect(spoken()).toBe('1.600')
    expect(warned).not.toHaveBeenCalled()
    expect(failed).not.toHaveBeenCalled()
    dispose()
    box.remove()
  })

  it('stops its drums when it unmounts', async () => {
    const page = await mount(() => <GlassCounter value={3} />)
    const element = reel()
    unmount()
    expect(page.innerHTML).toBe('')
    expect(element.querySelector('[data-reel]')).toBeNull()
  })
})
