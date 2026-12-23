import { signal } from '@angular/core'
import { GlassCounter } from '@skylence-ai/liquidglass-angular'
import { beforeAll, describe, expect, it } from 'vite-plus/test'

import { loadGlassCss, must, onClock, render } from './helpers.ts'

beforeAll(loadGlassCss)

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
    await render(
      '<span lgGlassCounter [value]="1234.5" locales="en-US" [format]="{ minimumFractionDigits: 2 }"></span>',
      [GlassCounter],
    )
    expect(columns()).toHaveLength(6)
    expect(shown()).toBe('1,234.50')
    expect(spoken()).toBe('1,234.50')
  })

  for (const { follow, passes, way } of [
    { follow: false, passes: true, way: 'always onward' },
    { follow: true, passes: false, way: 'the way it went with follow' },
  ])
    it(`rolls to a new value: ${way}`, async () => {
      const value = signal(5)
      await render('<span lgGlassCounter [value]="value()" [follow]="follow"></span>', [GlassCounter], {
        value,
        follow,
      })
      const by = onClock()
      try {
        value.set(4)
        const digits = new Set<string>()
        await by.until(() => {
          digits.add(shown())
          return shown() === '4'
        })
        expect(spoken()).toBe('4')
        expect(digits.has('9')).toBe(passes)
      } finally {
        by.stop()
      }
    })

  it('new options make the drums again, an object that says the same does not', async () => {
    const locales = signal(new Intl.Locale('en-US'))
    const format = signal({ useGrouping: true })
    const fixture = await render(
      '<span lgGlassCounter [value]="1500" [locales]="locales()" [format]="format()"></span>',
      [GlassCounter],
      { locales, format },
    )
    const [before] = columns()
    format.set({ useGrouping: true })
    locales.set(new Intl.Locale('en-US'))
    await fixture.whenStable()
    expect(columns()[0]).toBe(before)
    locales.set(new Intl.Locale('de-DE'))
    await fixture.whenStable()
    expect(shown()).toBe('1.500')
    expect(spoken()).toBe('1.500')
  })

  it('stops its drums when it is destroyed', async () => {
    const fixture = await render('<span lgGlassCounter value="3"></span>', [GlassCounter])
    const element = reel()
    expect(shown()).toBe('3')
    fixture.destroy()
    expect(element.querySelector('[data-reel]')).toBeNull()
  })
})
