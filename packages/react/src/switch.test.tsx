import { useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassSwitch } from './switch.tsx'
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

async function render(node: ReactNode, into: Document = document): Promise<HTMLElement> {
  host = into.createElement('div')
  host.style.cssText = 'position:absolute;left:100px;top:100px'
  into.body.append(host)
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
  const found = host?.querySelector<HTMLElement>('[data-glass-switch]')
  if (found === null || found === undefined) throw new Error('no switch')
  return found
}
const input = (): HTMLInputElement => {
  const found = track().querySelector('input')
  if (found === null) throw new Error('no input')
  return found
}

/** A pointer on the track: down at `from` (CSS px from its left edge), moved to `to` in steps, let go. */
function drag(from: number, to: number, pointerType = 'mouse'): void {
  const t = track()
  const r = t.getBoundingClientRect()
  const y = r.top + r.height / 2
  const at = (x: number): PointerEventInit => ({
    clientX: r.left + x,
    clientY: y,
    pointerId: 7,
    pointerType,
    bubbles: true,
  })
  t.dispatchEvent(new PointerEvent('pointerdown', { ...at(from), button: 0 }))
  for (let i = 1; i <= 6; i++) t.dispatchEvent(new PointerEvent('pointermove', at(from + ((to - from) * i) / 6)))
  t.dispatchEvent(new PointerEvent('pointerup', at(to)))
  // The click a pointer on the track sends (none after a touch drag in some browsers): it must toggle nothing.
  if (pointerType === 'mouse')
    t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + to, clientY: y }))
}

/**
 * A drag that stops for 120 ms before it is let go, so no flick decides it (events a script sends come within
 * microseconds: a drag of a few px reads as a fast flick): the knob goes to the nearer side. The switch reads
 * the speed from the events' own times, which are given here.
 */
function place(from: number, to: number): void {
  const t = track()
  const r = t.getBoundingClientRect()
  const send = (type: string, x: number, time: number): void => {
    const init = { clientX: r.left + x, clientY: r.top + 14, pointerId: 8, pointerType: 'mouse', bubbles: true }
    t.dispatchEvent(Object.defineProperty(new PointerEvent(type, init), 'timeStamp', { value: time }))
  }
  send('pointerdown', from, 1000)
  send('pointermove', to, 1001)
  send('pointermove', to, 1121)
  send('pointerup', to, 1121)
}

/** A switch its owner keeps in its state. */
function Owner(): ReactNode {
  const [on, setOn] = useState(false)
  return <GlassSwitch tier="css" checked={on} onCheckedChange={setOn} />
}

/** The form in the page. */
const formOf = (): HTMLFormElement => {
  const found = host?.querySelector('form')
  if (found === null || found === undefined) throw new Error('no form')
  return found
}

/** A press without a move: down and up at the same point, then the click. */
const tap = (): void => {
  drag(10, 10)
}

// What a switch does is the same on either tier: the tests that do not look at its glass draw none
// (tier="css"), so the WebGL of the browser project's other files is not slowed by them.
describe('GlassSwitch', () => {
  it('renders a checkbox with role switch inside its track, on the server and never with a tier', () => {
    const html = renderToString(<GlassSwitch name="wifi" defaultChecked />)
    expect(html).toContain('data-glass-switch=""')
    expect(html).toContain('data-glass-size="md"')
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('role="switch"')
    expect(html).not.toContain('data-glass-tier')
  })

  it('draws its glass on the webgl2 tier once it can, in a canvas around the track', async () => {
    await render(<GlassSwitch />)
    await expect.poll(() => track().dataset['glassTier']).toBe('webgl2')
    const canvas = track().querySelector('canvas')
    expect(canvas?.getAttribute('aria-hidden')).toBe('true')
    // md: a 28 px track in a canvas 60 units beside it, 50 above (1/60 of its height each).
    const t = track().getBoundingClientRect()
    const c = canvas?.getBoundingClientRect()
    expect(t.height).toBe(28)
    // (Layout is in 1/64 px.)
    expect(c?.left).toBeCloseTo(t.left - 28, 1)
    expect(c?.top).toBeCloseTo(t.top - (50 * 28) / 60, 1)
  })

  it('uncontrolled: a press on the track toggles it, once', async () => {
    const changes = vi.fn<(checked: boolean) => void>()
    await render(<GlassSwitch tier="css" defaultChecked={false} onCheckedChange={changes} />)
    tap()
    expect(input().checked).toBe(true)
    expect(changes.mock.calls).toEqual([[true]])
    tap()
    expect(input().checked).toBe(false)
  })

  it('controlled: the press asks, and the switch stays as its owner says', async () => {
    const asked = vi.fn<(checked: boolean) => void>()
    await render(<GlassSwitch tier="css" checked={false} onCheckedChange={asked} />)
    tap()
    expect(asked.mock.calls).toEqual([[true]])
    await frames()
    expect(input().checked).toBe(false)
  })

  it('controlled: follows its state when the owner changes it', async () => {
    await render(<Owner />)
    tap()
    await expect.poll(() => input().checked).toBe(true)
    tap()
    await expect.poll(() => input().checked).toBe(false)
  })

  it('drags to the other side, and a drag that does not pass half way changes nothing', async () => {
    await render(<GlassSwitch tier="css" />)
    drag(20, 60)
    expect(input().checked).toBe(true)
    place(50, 40)
    expect(input().checked).toBe(true)
    // Under 3 px a drag is a press: it toggles.
    drag(50, 52)
    expect(input().checked).toBe(false)
  })

  it('submits its name and value with the form while on', async () => {
    await render(
      <form>
        <GlassSwitch tier="css" name="wifi" value="yes" defaultChecked />
      </form>,
    )
    const form = formOf()
    expect([...new FormData(form).entries()]).toEqual([['wifi', 'yes']])
    tap()
    expect([...new FormData(form).entries()]).toEqual([])
  })

  it('a label around it toggles it once, and so does a press on the track inside that label', async () => {
    await render(
      <label>
        <GlassSwitch tier="css" />
        <span id="text">Wi-Fi</span>
      </label>,
    )
    host?.querySelector<HTMLElement>('#text')?.click()
    expect(input().checked).toBe(true)
    tap()
    expect(input().checked).toBe(false)
  })

  it('gives its colour to the track before the glass draws and where it cannot (review F2)', async () => {
    expect(renderToString(<GlassSwitch color="#ff0000" />)).toContain('--glass-switch-color:#ff0000')
    await render(<GlassSwitch color="#ff0000" tier="css" defaultChecked />)
    await expect.poll(() => getComputedStyle(track()).backgroundColor).toBe('rgb(255, 0, 0)')
  })

  it('takes its colour away again when the color prop goes (#59 R1)', async () => {
    await render(<GlassSwitch color="#ff0000" tier="css" />)
    flushSync(() => {
      root?.render(<GlassSwitch tier="css" />)
    })
    await frames()
    expect(track().style.getPropertyValue('--glass-switch-color')).toBe('')
  })

  it('passes className and style to the track, and id, aria and a ref to the input', async () => {
    let ref: HTMLInputElement | null = null
    await render(
      <GlassSwitch
        id="s"
        aria-label="Wi-Fi"
        className="mine"
        style={{ marginLeft: 3 }}
        ref={(node) => {
          ref = node
        }}
      />,
    )
    expect(track().className).toBe('mine')
    expect(track().style.marginLeft).toBe('3px')
    expect(input().id).toBe('s')
    expect(input().getAttribute('aria-label')).toBe('Wi-Fi')
    expect(ref).toBe(input())
  })

  it('never toggles while disabled, and is dimmed', async () => {
    await render(<GlassSwitch tier="css" disabled />)
    tap()
    expect(input().checked).toBe(false)
    expect(getComputedStyle(track()).opacity).toBe('0.4')
  })

  it('puts the element back as it was when it unmounts its glass (tier="css")', async () => {
    await render(<GlassSwitch tier="css" />)
    expect(track().dataset['glassTier']).toBe('css')
    expect(track().querySelector('canvas')).toBeNull()
  })
})

/** A frame whose window gives no WebGL2 context, on a canvas or off screen, with glass.css. */
async function withoutWebGL2(): Promise<{ frame: HTMLIFrameElement; doc: Document }> {
  const frame = document.createElement('iframe')
  frame.style.cssText = 'width:300px;height:200px;border:0'
  document.body.append(frame)
  const win = frame.contentWindow as (Window & typeof globalThis) | null
  const doc = frame.contentDocument
  if (win === null || doc === null) throw new Error('no frame')
  const proto = win.HTMLCanvasElement.prototype
  // Kept to be called with the canvas as `this` below.
  // oxlint-disable-next-line typescript/unbound-method
  const getContext = proto.getContext
  Object.defineProperty(proto, 'getContext', {
    value(this: HTMLCanvasElement, kind: string, ...rest: unknown[]): unknown {
      return kind === 'webgl2' ? null : Reflect.apply(getContext, this, [kind, ...rest])
    },
  })
  Reflect.deleteProperty(win, 'OffscreenCanvas')
  await styled(doc)
  return { frame, doc }
}

// Their Switch's known bugs (findings/review/original-repo-code-review.md 5, 11, 12), written first.
describe('GlassSwitch, where theirs fails', () => {
  it('without WebGL2 still shows a usable switch: a track, a knob and the colour while on (their #112)', async () => {
    const { frame, doc } = await withoutWebGL2()
    try {
      await render(<GlassSwitch />, doc)
      await frames(3)
      const t = track()
      expect(t.dataset['glassTier']).toBe('css')
      expect(t.querySelector('canvas')).toBeNull()
      const off = getComputedStyle(t).backgroundColor
      expect(off).toBe('rgb(198, 197, 201)')
      const knob = getComputedStyle(t, '::after')
      expect(knob.backgroundColor).toBe('rgb(255, 255, 255)')
      expect(Number(knob.width.replace('px', ''))).toBeGreaterThan(30)
      tap()
      expect(input().checked).toBe(true)
      // (After its 0.2 s transition.)
      await expect.poll(() => getComputedStyle(t).backgroundColor).toBe('rgb(50, 145, 255)')
    } finally {
      root?.unmount()
      root = null
      frame.remove()
    }
  })

  it('after a touch drag, a label tap and Space still toggle it (their review 11)', async () => {
    await render(
      <>
        <GlassSwitch tier="css" id="s" />
        <label htmlFor="s" id="label">
          Wi-Fi
        </label>
      </>,
    )
    drag(20, 60, 'touch')
    expect(input().checked).toBe(true)
    host?.querySelector<HTMLElement>('#label')?.click()
    expect(input().checked).toBe(false)
    input().focus()
    await userEvent.keyboard(' ')
    expect(input().checked).toBe(true)
  })

  it('a press on the track focuses the switch, so the keys work next (their review 12)', async () => {
    await render(<GlassSwitch tier="css" />)
    const t = track()
    const r = t.getBoundingClientRect()
    t.dispatchEvent(
      new PointerEvent('pointerdown', {
        clientX: r.left + 5,
        clientY: r.top + 5,
        button: 0,
        pointerId: 3,
        pointerType: 'mouse',
        bubbles: true,
      }),
    )
    expect(document.activeElement).toBe(input())
    t.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 3, pointerType: 'mouse', bubbles: true }))
    expect(input().checked).toBe(false)
    await userEvent.keyboard(' ')
    expect(input().checked).toBe(true)
  })
})
