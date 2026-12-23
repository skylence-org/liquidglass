import { StrictMode, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassSlider } from './slider.tsx'
import { frames } from './test-helpers.ts'

const STYLES = new URL('../../core/glass.css', import.meta.url).href

/** Loads glass.css into a document. */
async function styled(doc: Document): Promise<void> {
  const link = doc.createElement('link')
  link.rel = 'stylesheet'
  link.href = STYLES
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  doc.head.append(link)
  await loaded
}

beforeAll(async () => {
  await styled(document)
})

let root: Root | null = null
let host: HTMLElement | null = null

/** Renders into a 300 px wide box at 100, 100. */
async function render(node: ReactNode): Promise<HTMLElement> {
  host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:100px;top:100px;width:300px'
  document.body.append(host)
  const mounted = createRoot(host)
  root = mounted
  flushSync(() => {
    mounted.render(node)
  })
  await frames()
  return host
}

afterEach(() => {
  root?.unmount()
  root = null
  host?.remove()
  host = null
})

const track = (): HTMLElement => {
  const found = host?.querySelector<HTMLElement>('[data-glass-slider]')
  if (found === null || found === undefined) throw new Error('no slider')
  return found
}
const input = (): HTMLInputElement => {
  const found = track().querySelector('input')
  if (found === null) throw new Error('no input')
  return found
}

/** A pointer on the track: down at `from` (CSS px from its left edge), moved to `to` in steps, let go. */
function drag(from: number, to: number): void {
  const t = track()
  const r = t.getBoundingClientRect()
  const at = (x: number): PointerEventInit => ({
    clientX: r.left + x,
    clientY: r.top + r.height / 2,
    pointerId: 7,
    pointerType: 'mouse',
    bubbles: true,
  })
  t.dispatchEvent(new PointerEvent('pointerdown', { ...at(from), button: 0 }))
  for (let i = 1; i <= 6; i++) t.dispatchEvent(new PointerEvent('pointermove', at(from + ((to - from) * i) / 6)))
  t.dispatchEvent(new PointerEvent('pointerup', at(to)))
}

/** The form in the page. */
const formOf = (): HTMLFormElement => {
  const found = host?.querySelector('form')
  if (found === null || found === undefined) throw new Error('no form')
  return found
}

/** A slider its owner keeps in its state. */
function Owner(): ReactNode {
  const [value, setValue] = useState(20)
  return <GlassSlider tier="css" value={value} onValueChange={setValue} showValue label="Volume" />
}

/** The digits the counter shows: in each column, the one seen. */
const shown = (): string =>
  [...(host?.querySelectorAll<HTMLElement>('[data-glass-slider-value] [data-reel="col"]') ?? [])]
    .map((col) =>
      [...col.querySelectorAll<HTMLElement>('[data-reel="digit"]')]
        .filter((d) => d.style.opacity === '1')
        .map((d) => d.textContent)
        .join(''),
    )
    .join('')

// What a slider does is the same on either tier: the tests that do not look at its glass draw none
// (tier="css"), so the WebGL of the browser project's other files is not slowed by them.
describe('GlassSlider', () => {
  it('renders a range input inside its track, on the server, with its label and value', () => {
    const html = renderToString(<GlassSlider name="volume" defaultValue={30} label="Volume" showValue />)
    expect(html).toContain('data-glass-slider=""')
    expect(html).toContain('data-glass-size="md"')
    expect(html).toContain('type="range"')
    expect(html).toContain('value="30"')
    expect(html).toContain('>Volume</label>')
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toContain('data-glass-tier')
  })

  it('draws its glass on the webgl2 tier once it can, in a canvas around the track', async () => {
    await render(<GlassSlider />)
    await expect.poll(() => track().dataset['glassTier']).toBe('webgl2')
    const canvas = track().querySelector('canvas')
    expect(canvas?.getAttribute('aria-hidden')).toBe('true')
    // md: a 12 px track (32 units), the strip 68 units and 8 px tall, the canvas 80 units beside it and 80 above its middle.
    const t = track().getBoundingClientRect()
    const c = canvas?.getBoundingClientRect()
    expect(t.height).toBeCloseTo(33.5, 1)
    expect(c?.left).toBeCloseTo(t.left - 30, 1)
    expect(c?.top).toBeCloseTo(t.top + 33.5 / 2 - 30, 1)
    expect(c?.width).toBeCloseTo(t.width + 60, 1)
  })

  it('uncontrolled: a drag moves it, and says so', async () => {
    const changes = vi.fn<(value: number) => void>()
    await render(<GlassSlider tier="css" defaultValue={50} onValueChange={changes} />)
    drag(150, 210)
    expect(input().value).toBe('70')
    expect(changes.mock.calls.at(-1)).toEqual([70])
  })

  it('controlled: the drag asks, and the slider stays where its owner says', async () => {
    const asked = vi.fn<(value: number) => void>()
    await render(<GlassSlider tier="css" value={50} onValueChange={asked} />)
    drag(150, 210)
    expect(asked).toHaveBeenCalled()
    await frames()
    expect(input().value).toBe('50')
  })

  it('controlled: follows its owner, and its value rolls to the new one', async () => {
    await render(<Owner />)
    expect(shown()).toBe('20')
    drag(60, 150)
    await expect.poll(() => input().value).toBe('50')
    await expect.poll(shown, { timeout: 4000 }).toBe('50')
  })

  it('submits its name and value with the form, and the keys step it', async () => {
    await render(
      <form>
        <GlassSlider tier="css" name="volume" defaultValue={10} min={0} max={20} step={2} />
      </form>,
    )
    const form = formOf()
    expect([...new FormData(form).entries()]).toEqual([['volume', '10']])
    input().focus()
    await userEvent.keyboard('{ArrowRight}')
    expect([...new FormData(form).entries()]).toEqual([['volume', '12']])
  })

  it('its label names the input', async () => {
    await render(<GlassSlider tier="css" label="Brightness" />)
    const label = host?.querySelector('label')
    expect(label?.htmlFor).toBe(input().id)
    expect(input().labels?.[0]).toBe(label)
  })

  it('gives its colour to the fill before the glass draws and where it cannot', async () => {
    expect(renderToString(<GlassSlider color="#ff0000" />)).toContain('--glass-slider-color:#ff0000')
    await render(<GlassSlider color="#ff0000" tier="css" />)
    await expect.poll(() => getComputedStyle(track(), '::before').backgroundImage).toContain('rgb(255, 0, 0)')
  })

  it('takes its colour away again when the color prop goes (#59 R1)', async () => {
    await render(<GlassSlider color="#ff0000" tier="css" />)
    flushSync(() => {
      root?.render(<GlassSlider tier="css" />)
    })
    await frames()
    expect(track().style.getPropertyValue('--glass-slider-color')).toBe('')
  })

  it('passes className and style to the slider, and id, aria and a ref to the input', async () => {
    let ref: HTMLInputElement | null = null
    await render(
      <GlassSlider
        id="s"
        aria-label="Volume"
        className="mine"
        style={{ marginLeft: 3 }}
        ref={(node) => {
          ref = node
        }}
      />,
    )
    const field = host?.querySelector<HTMLElement>('[data-glass-slider-field]')
    expect(field?.className).toBe('mine')
    expect(field?.style.marginLeft).toBe('3px')
    expect(input().id).toBe('s')
    expect(input().getAttribute('aria-label')).toBe('Volume')
    expect(ref).toBe(input())
  })

  it('never moves while disabled, and is dimmed', async () => {
    await render(<GlassSlider tier="css" disabled defaultValue={50} />)
    drag(150, 280)
    expect(input().value).toBe('50')
    expect(getComputedStyle(track()).opacity).toBe('0.4')
  })

  it('in StrictMode (effects run twice) its value is never any other number than the one it was given', async () => {
    await render(
      <StrictMode>
        <GlassSlider tier="css" defaultValue={50} showValue />
      </StrictMode>,
    )
    const seen = new Set<string>([shown()])
    for (let i = 0; i < 12; i++) {
      // oxlint-disable-next-line no-await-in-loop
      await frames()
      seen.add(shown())
    }
    expect([...seen]).toEqual(['50'])
  })
})

// Their RangeSlider's known bugs (findings/review/original-repo-code-review.md 12, 23).
describe('GlassSlider, where theirs fails', () => {
  it('a press on the track focuses the slider, so the keys work next (their review 12)', async () => {
    await render(<GlassSlider tier="css" defaultValue={50} />)
    drag(30, 30)
    expect(document.activeElement).toBe(input())
    expect(input().value).toBe('10')
    await userEvent.keyboard('{ArrowRight}')
    expect(input().value).toBe('11')
  })

  it('a drag stays on the grid from min, and a step of 0.1 shows 0.3, not 0.30000000000000004 (their review 23)', async () => {
    await render(<GlassSlider tier="css" min={0} max={1} step={0.1} defaultValue={0} showValue />)
    drag(0, 90)
    expect(input().value).toBe('0.3')
    await expect.poll(shown, { timeout: 4000 }).toBe('03')
    expect(host?.querySelector('[data-glass-slider-value]')?.textContent).toContain('.')
  })
})
