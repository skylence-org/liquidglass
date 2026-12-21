import { readFileSync } from 'node:fs'
import { transform } from 'lightningcss'
import { describe, expect, it } from 'vite-plus/test'

/** glass.css as a production build ships it: minified, which folds `calc(1.25 / 0.875)` into the ratio 1.42857. */
const css = transform({
  filename: 'glass.css',
  code: readFileSync(new URL('../packages/core/glass.css', import.meta.url)),
  minify: true,
}).code.toString()

/** The declarations of the one rule with exactly this selector, as a map. */
function rule(selector: string): Map<string, string> {
  const at = css.indexOf(`${selector}{`)
  if (at < 0) throw new Error(`no rule ${selector}`)
  const body = css.slice(at + selector.length + 1, css.indexOf('}', at))
  return new Map(body.split(';').map((d) => [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1)] as const))
}

/** A length in px; NaN for a ratio, which a minifier rounds. */
function px(value: string | undefined): number {
  const m = /^(-?[\d.]+)(px|rem)$/u.exec(value ?? '')
  return m === null ? Number.NaN : Number(m[1]) * (m[2] === 'rem' ? 16 : 1)
}

describe('glass.css under the production minifier', () => {
  it('folds no unitless ratio into a button or group item line-height (14px x 1.42857 floors to 19.98px)', () => {
    const button = rule(':where([data-glass-button])')
    expect(button.get('font-size')).toBe('.875rem')
    expect(px(button.get('line-height'))).toBe(20)
  })

  it.each([
    ['sm', 19.5],
    ['lg', 22.5],
  ])('gives a %s button the line box %s px the original measures', (size, height) => {
    expect(px(rule(`:where([data-glass-button][data-glass-size=${size}])`).get('line-height'))).toBe(height)
  })

  it('gives group items the same three line boxes', () => {
    expect(
      rule(
        ':where([data-glass-button-group]) :where(button,a[href],[data-glass-item],[data-glass-text]):not(:where([data-glass-button-group] [data-glass-menu] *))',
      ).get('line-height'),
    ).toBe('var(--glass-item-lh)')
    expect(px(rule(':where([data-glass-button-group])').get('--glass-item-lh'))).toBe(20)
    expect(px(rule(':where([data-glass-button-group][data-glass-size=sm])').get('--glass-item-lh'))).toBe(19.5)
    expect(px(rule(':where([data-glass-button-group][data-glass-size=lg])').get('--glass-item-lh'))).toBe(22.5)
  })
})
