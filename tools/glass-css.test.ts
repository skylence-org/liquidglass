import { readFileSync } from 'node:fs'
import { transform } from 'lightningcss'
import { describe, expect, it } from 'vite-plus/test'

/** glass.css as a production build ships it: minified, which rounds ratios (`calc(1.25 / 0.875)` comes out as 1.42857). */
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

/** The declarations of the first rule after each place that says this. */
const bodies = (at: string): string[] =>
  css
    .split(at)
    .slice(1)
    .map((rest) => rest.slice(rest.indexOf('{') + 1, rest.indexOf('}')))

/** A length in px; NaN for anything else. */
function px(value: string | undefined): number {
  const m = /^(-?[\d.]+)(px|rem)$/u.exec(value ?? '')
  return m === null ? Number.NaN : Number(m[1]) * (m[2] === 'rem' ? 16 : 1)
}

/** The line of text of `size` with a line height that is a share of it (a length would not scale for text of another size), in px as Blink lays it out: down to a 64th. */
const line = (size: string | undefined, ratio: string | undefined): number =>
  Math.floor(px(size) * Number(ratio) * 64) / 64

describe('glass.css under the production minifier', () => {
  it('gives a button a line of 20 px (14 px x 1.42857 floors to 19.98 px)', () => {
    const button = rule(':where([data-glass-button])')
    expect(button.get('font-size')).toBe('.875rem')
    expect(line(button.get('font-size'), button.get('line-height'))).toBe(20)
  })

  it.each([
    ['sm', 19.5],
    ['lg', 22.5],
  ])('gives a %s button the line box %s px the original measures', (size, height) => {
    const button = rule(`:where([data-glass-button][data-glass-size=${size}])`)
    expect(line(button.get('font-size'), button.get('line-height'))).toBe(height)
  })

  it('gives group items the same three line boxes', () => {
    expect(
      rule(
        ':where([data-glass-button-group]) :where(button,a[href],[data-glass-item],[data-glass-text]):not(:where([data-glass-button-group] [data-glass-menu] *))',
      ).get('line-height'),
    ).toBe('var(--glass-item-lh)')
    for (const [size, height] of [
      ['', 20],
      ['[data-glass-size=sm]', 19.5],
      ['[data-glass-size=lg]', 22.5],
    ] as const) {
      const group = rule(`:where([data-glass-button-group]${size})`)
      expect(line(group.get('--glass-item-fs'), group.get('--glass-item-lh'))).toBe(height)
    }
  })
})

describe('the page says its theme with --glass-scheme (#218)', () => {
  it('gives every part that turns dark by a class or data-theme the same look by a style query', () => {
    const byClass = bodies(':where(.dark,[data-theme=dark]) ')
    expect(byClass.length).toBeGreaterThan(0)
    expect(bodies('@container style(--glass-scheme:dark){')).toEqual(expect.arrayContaining(byClass))
  })
})

describe('glass.css in Safari', () => {
  it('says -webkit-user-select wherever it says user-select: Safari knows no other', () => {
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)].map(([, selector = '', body = '']) => ({
      selector,
      body,
    }))
    const said = rules.filter(({ body }) => /(?:^|;)user-select:/u.test(body))
    expect(said.length).toBeGreaterThan(0)
    expect(said.filter(({ body }) => !body.includes('-webkit-user-select:')).map((r) => r.selector)).toEqual([])
  })
})
