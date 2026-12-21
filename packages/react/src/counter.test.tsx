import { createCounter } from '@skylence-ai/liquidglass'
import { StrictMode, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassCounter } from './counter.tsx'
import { frames, onClock } from './test-helpers.ts'

const STYLES = new URL('../../core/glass.css', import.meta.url).href

beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = STYLES
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

let root: Root | null = null
let host: HTMLElement | null = null

function mount(): HTMLElement {
  host = document.createElement('div')
  document.body.append(host)
  return host
}

/** Renders into a box of its own. */
async function render(node: ReactNode): Promise<void> {
  root = createRoot(mount())
  const mounted = root
  flushSync(() => {
    mounted.render(node)
  })
  await frames()
}

/** Renders another tree into the box `render` made. */
function again(node: ReactNode): void {
  const mounted = root
  flushSync(() => {
    mounted?.render(node)
  })
}

afterEach(() => {
  root?.unmount()
  root = null
  host?.remove()
  host = null
  vi.restoreAllMocks()
})

const reel = (): HTMLElement => {
  const found = host?.querySelector<HTMLElement>('[data-glass-counter]')
  if (found === null || found === undefined) throw new Error('no counter')
  return found
}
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
const spoken = (): string | null => host?.querySelector('[data-glass-counter-text]')?.textContent ?? null

/**
 * The digits the one column shows, until it rests on `target`: the drums turn on the clock `by` runs by hand, and
 * the digit is read after every frame of it, so none is missed on a slow page.
 */
async function roll(by: ReturnType<typeof onClock>, target: string): Promise<string[]> {
  const digits: string[] = []
  await by.until(() => {
    const col = columns()[0]
    if (col === undefined) throw new Error('no column')
    const digit = seen(col)
    digits.push(digit)
    const rests = [...col.querySelectorAll<HTMLElement>('[data-reel="digit"]')].every(
      (c) => c.style.transform === 'none',
    )
    return digit === target && rests
  })
  return digits
}

describe('GlassCounter', () => {
  it('renders its number as text on the server, with the drums hidden and one text for a screen reader', () => {
    const html = renderToString(<GlassCounter value={1500} locales="de-DE" />)
    expect(html).toContain('data-glass-counter=""')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('>1.500</span>')
    expect(html.match(/1\.500/gu)).toHaveLength(2)
  })

  it('shows the number on drums, one column a digit, with its separators between', async () => {
    await render(<GlassCounter value={1234.5} locales="en-US" format={{ minimumFractionDigits: 2 }} />)
    expect(columns()).toHaveLength(6)
    expect(shown()).toBe('1,234.50')
    expect(spoken()).toBe('1,234.50')
    expect(reel().getAttribute('aria-hidden')).toBe('true')
  })

  it('writes the number with the locale and format it is given', async () => {
    await render(<GlassCounter value={0.256} locales="en-US" format={{ style: 'percent' }} />)
    expect(spoken()).toBe('26%')
    expect(shown()).toBe('26%')
  })

  it('a new value rolls to it, and it is the text read out at once', async () => {
    await render(<GlassCounter value={20} locales="en-US" />)
    const by = onClock()
    try {
      again(<GlassCounter value={50} locales="en-US" />)
      expect(spoken()).toBe('50')
      await by.until(() => shown() === '50')
    } finally {
      by.stop()
    }
  })

  it('the same number said again leaves the drums as they are', async () => {
    await render(<GlassCounter value={7} locales="en-US" />)
    const before = columns()[0]
    again(<GlassCounter value={7} locales="en-US" />)
    await frames()
    expect(columns()[0]).toBe(before)
  })

  it('as a counter it always turns onward: one down is nine numbers round', async () => {
    await render(<GlassCounter value={5} />)
    const by = onClock()
    try {
      again(<GlassCounter value={4} />)
      const digits = await roll(by, '4')
      expect(digits).toContain('9')
      expect(digits.at(-1)).toBe('4')
    } finally {
      by.stop()
    }
  })

  it('with follow it turns the way the value went: one down is one number', async () => {
    await render(<GlassCounter value={5} follow />)
    const by = onClock()
    try {
      again(<GlassCounter value={4} follow />)
      const digits = await roll(by, '4')
      expect(new Set(digits)).toEqual(new Set(['5', '4']))
    } finally {
      by.stop()
    }
  })

  it('under reduced motion the new number is simply there', async () => {
    await render(<GlassCounter value={5} />)
    vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: true }) as MediaQueryList)
    again(<GlassCounter value={4} />)
    expect(shown()).toBe('4')
  })

  it('draws no glass: no canvas, no tier, so it is the same with WebGL2 off', async () => {
    await render(<GlassCounter value={3} />)
    expect(host?.querySelector('canvas')).toBeNull()
    expect(host?.querySelector('[data-glass-tier]')).toBeNull()
  })

  it('passes className, style, aria and a ref to the outer span', async () => {
    let ref: HTMLSpanElement | null = null
    await render(
      <GlassCounter
        value={3}
        className="mine"
        style={{ fontSize: 30 }}
        id="c"
        ref={(node) => {
          ref = node
        }}
      />,
    )
    const field = host?.querySelector<HTMLElement>('[data-glass-counter-field]')
    expect(field?.className).toBe('mine')
    expect(field?.style.fontSize).toBe('30px')
    expect(field?.id).toBe('c')
    expect(ref).toBe(field)
  })

  it('lays the drums out at the height of a line of its font, and the screen reader text takes no room', async () => {
    await render(<GlassCounter value={42} style={{ fontSize: 20 }} />)
    expect(reel().getBoundingClientRect().height).toBeCloseTo(24, 0)
    const field = host?.querySelector<HTMLElement>('[data-glass-counter-field]')
    expect(field?.getBoundingClientRect().width).toBeCloseTo(reel().getBoundingClientRect().width, 0)
  })

  it('in StrictMode (effects run twice) it is never any other number than the one it was given', async () => {
    await render(
      <StrictMode>
        <GlassCounter value={50} locales="en-US" />
      </StrictMode>,
    )
    const all = new Set<string>([shown()])
    for (let i = 0; i < 12; i++) {
      // oxlint-disable-next-line no-await-in-loop
      await frames()
      all.add(shown())
    }
    expect([...all]).toEqual(['50'])
  })

  it('new options make the drums again, an object that says the same does not', async () => {
    await render(<GlassCounter value={1500} locales="en-US" format={{ useGrouping: true }} />)
    const before = reel()
    again(<GlassCounter value={1500} locales="en-US" format={{ useGrouping: true }} />)
    await frames()
    expect(columns().length).toBe(4)
    expect(shown()).toBe('1,500')
    again(<GlassCounter value={1500} locales="de-DE" format={{ useGrouping: true }} />)
    await frames()
    expect(shown()).toBe('1.500')
    expect(spoken()).toBe('1.500')
    expect(reel()).toBe(before)
  })
})

// Their GlassCounter's known bug (findings/review/original-repo-code-review.md 34): the text depends on the
// default locale, with no suppressHydrationWarning, so a page prerendered in one language and hydrated in
// another reports a hydration error.
describe('GlassCounter, where theirs fails', () => {
  it('hydrates without an error when the browser writes the number in another language than the server did (their review 34)', async () => {
    const asked = vi.spyOn(console, 'error')
    const html = renderToString(<GlassCounter value={1500} locales="en-US" />)
    const box = mount()
    box.innerHTML = html
    const errors: unknown[] = []
    flushSync(() => {
      hydrateRoot(box, <GlassCounter value={1500} locales="de-DE" />, {
        onRecoverableError: (error) => {
          errors.push(error)
        },
      })
    })
    await frames(2)
    expect(errors).toEqual([])
    expect(asked).not.toHaveBeenCalled()
    expect(shown()).toBe('1.500')
    expect(spoken()).toBe('1.500')
  })
})

/** The text a screen reader gets from `node`: its text, leaving out whatever is aria-hidden. */
const readOut = (node: Node): string => {
  if (node instanceof Element && node.getAttribute('aria-hidden') === 'true') return ''
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
  return [...node.childNodes].map((child) => readOut(child)).join('')
}

describe('createCounter on an element of its own (core)', () => {
  it('is read out as its number, not as the digits of every drum', async () => {
    const el = document.createElement('span')
    el.textContent = '1,204'
    mount().append(el)
    const counter = createCounter(el, { locales: 'en-US' })
    expect(readOut(el)).toBe('1,204')
    counter.show(1310)
    expect(readOut(el)).toBe('1,310')
    await frames()
    expect(readOut(el)).toBe('1,310')
    counter.destroy()
    expect(el.textContent).toBe('1,204')
  })

  it('adds no text of its own inside an aria-hidden element (GlassCounter, the slider say the number themselves)', async () => {
    await render(<GlassCounter value={42} locales="en-US" />)
    expect(reel().querySelector('[data-glass-counter-text]')).toBeNull()
    expect(readOut(host as HTMLElement)).toBe('42')
  })
})
