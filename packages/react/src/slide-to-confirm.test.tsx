import { StrictMode, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassSlideToConfirm } from './slide-to-confirm.tsx'
import { frames, onClock } from './test-helpers.ts'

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

const slide = (): HTMLElement => {
  const found = host?.querySelector<HTMLElement>('[data-glass-slide-confirm]')
  if (found === null || found === undefined) throw new Error('no slide')
  return found
}
const input = (): HTMLInputElement => {
  const found = slide().querySelector('input')
  if (found === null) throw new Error('no input')
  return found
}
const part = (name: string): HTMLElement => {
  const found = slide().querySelector<HTMLElement>(`[data-glass-slide="${name}"]`)
  if (found === null) throw new Error(`no ${name}`)
  return found
}

/** A pointer on the thumb (4 px in, 40 px wide), moved `to` px along in steps, let go. */
function drag(to: number): void {
  const t = slide()
  const r = t.getBoundingClientRect()
  const at = (x: number): PointerEventInit => ({
    clientX: r.left + x,
    clientY: r.top + r.height / 2,
    pointerId: 7,
    pointerType: 'mouse',
    bubbles: true,
  })
  t.dispatchEvent(new PointerEvent('pointerdown', { ...at(24), button: 0 }))
  for (let i = 1; i <= 6; i++) t.dispatchEvent(new PointerEvent('pointermove', at(24 + (to * i) / 6)))
  t.dispatchEvent(new PointerEvent('pointerup', at(24 + to)))
}

/** The end of the thumb's travel in a 300 px track of 48 px height. */
const END = 300 - 48

const quiet = { hint: false, tier: 'css' } as const

/** A slide whose instruction and disabled the test changes. */
function Changing({ text, disabled }: { text: string; disabled: boolean }): ReactNode {
  return (
    <GlassSlideToConfirm {...quiet} onConfirm={() => 0} disabled={disabled}>
      {text}
    </GlassSlideToConfirm>
  )
}

describe('GlassSlideToConfirm', () => {
  it('renders its instruction as plain text on the server', () => {
    const html = renderToString(<GlassSlideToConfirm onConfirm={() => 0}>Slide to send $240</GlassSlideToConfirm>)
    expect(html).toContain('data-glass-slide-confirm')
    expect(html).toContain('Slide to send $240')
    expect(html).not.toContain('<input')
  })

  it('is a native slider named by its instruction', async () => {
    await render(
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0}>
        Slide to send $240
      </GlassSlideToConfirm>,
    )
    expect(input().type).toBe('range')
    expect(input().getAttribute('aria-label')).toBe('Slide to send $240')
    expect(slide().dataset['glassTier']).toBe('css')
  })

  it('confirms when the thumb is dragged to the end, with the labels', async () => {
    // The action settles when the test says so, and the thumb's spring runs on frames of a clock run by hand: neither
    // depends on the pace of the page.
    const settle: (() => void)[] = []
    const onConfirm = vi.fn<() => Promise<void>>(
      () =>
        new Promise<void>((done) => {
          settle.push(done)
        }),
    )
    await render(
      <GlassSlideToConfirm {...quiet} onConfirm={onConfirm} pendingLabel="Sending" successLabel="Sent">
        Slide to send $240
      </GlassSlideToConfirm>,
    )
    // How far along it is, which pullPage follows, is on the element.
    expect(slide().dataset['glassValue']).toBe('0')
    const by = onClock()
    try {
      drag(END + 10)
      await by.until(() => slide().dataset['state'] === 'pending')
      expect(slide().dataset['glassValue']).toBe('100')
      expect(part('live').textContent).toBe('Sending')
      settle[0]?.()
      await by.until(() => slide().dataset['state'] === 'success')
      expect(part('live').textContent).toBe('Sent')
      expect(onConfirm).toHaveBeenCalledTimes(1)
    } finally {
      by.stop()
    }
  })

  it('calls the latest onConfirm and onConfirmError, without making the glass again', async () => {
    const seen: string[] = []
    function Owner(): ReactNode {
      const [round, setRound] = useState(1)
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setRound(2)
            }}
          >
            next
          </button>
          <GlassSlideToConfirm
            {...quiet}
            onConfirm={() => {
              seen.push(`confirm ${round}`)
              throw new Error('no')
            }}
            onConfirmError={() => {
              seen.push(`error ${round}`)
            }}
          >
            Slide
          </GlassSlideToConfirm>
        </>
      )
    }
    await render(<Owner />)
    const before = input()
    host?.querySelector('button')?.click()
    await frames(2)
    expect(input()).toBe(before)
    drag(END + 10)
    await vi.waitFor(
      () => {
        expect(seen).toEqual(['confirm 2', 'error 2'])
      },
      { timeout: 5000 },
    )
  })

  it('follows its instruction, the error label and disabled', async () => {
    await render(<Changing text="Slide to pay" disabled={false} />)
    expect(part('copy').textContent).toBe('Slide to pay')
    root?.render(<Changing text="Slide to send" disabled />)
    await vi.waitFor(() => {
      expect(part('copy').textContent).toBe('Slide to send')
    })
    expect(input().disabled).toBe(true)
    expect(input().getAttribute('aria-label')).toBe('Slide to send')
    expect(slide().dataset['disabled']).toBe('')
  })

  it('takes its colour and ink off again when the props go', async () => {
    await render(
      <GlassSlideToConfirm {...quiet} color="#ff0000" ink="#000000" onConfirm={() => 0}>
        Slide to pay
      </GlassSlideToConfirm>,
    )
    expect(slide().style.getPropertyValue('--glass-slide-color')).toBe('#ff0000')
    root?.render(
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0}>
        Slide to pay
      </GlassSlideToConfirm>,
    )
    await vi.waitFor(() => {
      expect(slide().style.getPropertyValue('--glass-slide-color')).toBe('')
    })
    expect(slide().style.getPropertyValue('--glass-slide-ink')).toBe('')
  })

  it('takes the mirror on and off with its prop', async () => {
    await render(
      <GlassSlideToConfirm {...quiet} mirror onConfirm={() => 0}>
        Slide to pay
      </GlassSlideToConfirm>,
    )
    expect(slide().dataset['mirror']).toBe('')
    root?.render(
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0}>
        Slide to pay
      </GlassSlideToConfirm>,
    )
    await vi.waitFor(() => {
      expect(slide().dataset['mirror']).toBeUndefined()
    })
  })

  it('does not start its shimmer over on every render', async () => {
    await render(
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0}>
        Slide
      </GlassSlideToConfirm>,
    )
    const band = part('band')
    root?.render(
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0}>
        Slide
      </GlassSlideToConfirm>,
    )
    await frames(2)
    expect(part('band')).toBe(band)
  })

  it('puts a custom icon in the thumb', async () => {
    await render(
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0} icon={<b data-testid="mine">$</b>}>
        Slide
      </GlassSlideToConfirm>,
    )
    expect(part('glyph').querySelector('b')?.textContent).toBe('$')
    expect(part('thumb').querySelector('[data-glass-slide="ink"]')).toBeNull()
    // The icon is not part of the instruction.
    expect(input().getAttribute('aria-label')).toBe('Slide')
    expect(part('copy').textContent).toBe('Slide')
  })

  it('takes a custom icon on and off while mounted (React never removes what the glass moved)', async () => {
    const plain = (
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0}>
        Slide
      </GlassSlideToConfirm>
    )
    await render(plain)
    expect(part('thumb').querySelector('[data-glass-slide="ink"]')).not.toBeNull()
    root?.render(
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0} icon={<b>$</b>}>
        Slide
      </GlassSlideToConfirm>,
    )
    await vi.waitFor(() => {
      expect(part('glyph').querySelector('b')?.textContent).toBe('$')
    })
    root?.render(plain)
    await vi.waitFor(() => {
      expect(part('thumb').querySelector('[data-glass-slide="ink"]')).not.toBeNull()
    })
    expect(host?.querySelectorAll('[data-glass-slide-confirm]')).toHaveLength(1)
  })

  it('survives StrictMode: one slider, still working', async () => {
    const onConfirm = vi.fn<() => void>()
    await render(
      <StrictMode>
        <GlassSlideToConfirm {...quiet} onConfirm={onConfirm}>
          Slide
        </GlassSlideToConfirm>
      </StrictMode>,
    )
    expect(slide().querySelectorAll('input')).toHaveLength(1)
    // The thumb's spring to the end runs on frames of a clock run by hand: how many it takes does not depend on the page.
    const by = onClock()
    try {
      drag(END + 10)
      await by.until(() => onConfirm.mock.calls.length > 0)
      expect(onConfirm).toHaveBeenCalledTimes(1)
    } finally {
      by.stop()
    }
  })

  it('takes its glass off when it is unmounted (#115)', async () => {
    await render(
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0}>
        Slide
      </GlassSlideToConfirm>,
    )
    const el = slide()
    expect(el.querySelector('input')).not.toBeNull()
    root?.unmount()
    root = null
    // What destroy() leaves: the instruction as React wrote it, and none of the glass's elements.
    await expect.poll(() => el.innerHTML).toBe('Slide')
  })

  it('leaves its element as React made it when unmounted', async () => {
    await render(
      <GlassSlideToConfirm {...quiet} onConfirm={() => 0}>
        Slide
      </GlassSlideToConfirm>,
    )
    const el = slide()
    root?.unmount()
    root = null
    expect(el.isConnected).toBe(false)
  })
})
