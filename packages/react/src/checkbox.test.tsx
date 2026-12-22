import { useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassCheckbox } from './checkbox.tsx'
import { byHand, frames } from './test-helpers.ts'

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

function mount(node: ReactNode, into: Document = document): HTMLElement {
  host = into.createElement('div')
  host.style.cssText = 'position:absolute;left:100px;top:100px'
  into.body.append(host)
  const mounted = createRoot(host)
  root = mounted
  flushSync(() => {
    mounted.render(node)
  })
  return host
}

async function render(node: ReactNode, into: Document = document): Promise<HTMLElement> {
  const made = mount(node, into)
  await frames()
  return made
}

afterEach(() => {
  root?.unmount()
  root = null
  host?.remove()
  host = null
})

const box = (): HTMLElement => {
  const found = host?.querySelector<HTMLElement>('[data-glass-checkbox]')
  if (found === null || found === undefined) throw new Error('no checkbox')
  return found
}
const input = (): HTMLInputElement => {
  const found = box().querySelector('input')
  if (found === null) throw new Error('no input')
  return found
}

/** A click on the box, as a user's: the input covering it takes it. */
const press = async (): Promise<void> => {
  await userEvent.click(input())
  // The real pointer stays where the click left it: put it back off the page's corner, or a glass
  // in another file of this browser (glass.test.tsx) starts out hovered.
  await userEvent.unhover(input())
}

/** A checked checkbox in this colour (none: the default). */
function Coloured({ color }: { color?: string | undefined }): ReactNode {
  return <GlassCheckbox tier="css" defaultChecked color={color} />
}

/** The second checkbox in the page. */
const second = (): HTMLElement => {
  const found = host?.querySelectorAll<HTMLElement>('[data-glass-checkbox]')[1]
  if (found === undefined) throw new Error('no second checkbox')
  return found
}

/** A checkbox its owner keeps in its state. */
function Owner(): ReactNode {
  const [on, setOn] = useState(false)
  return <GlassCheckbox tier="css" checked={on} onCheckedChange={setOn} />
}

const formOf = (): HTMLFormElement => {
  const found = host?.querySelector('form')
  if (found === null || found === undefined) throw new Error('no form')
  return found
}

// What a checkbox does is the same on either tier: the tests that do not look at its glass draw
// none (tier="css"), so the WebGL of the browser project's other files is not slowed by them.
/** The red the painted box shows, off its middle, over its alpha (the canvas is the glass's own, drawn into by its hand-off). */
function painted(): number {
  const canvas = box().querySelector('canvas')
  if (canvas === null) throw new Error('no canvas')
  const x = Math.round(canvas.width * (67 / 180))
  const y = Math.round(canvas.height * (67 / 260))
  const [r = 0, , , a = 0] = canvas.getContext('2d')?.getImageData(x, y, 1, 1).data ?? []
  return (r * a) / 255
}
describe('GlassCheckbox', () => {
  it('renders a checkbox inside its box, on the server and never with a tier', () => {
    const html = renderToString(<GlassCheckbox name="remember" defaultChecked />)
    expect(html).toContain('data-glass-checkbox=""')
    expect(html).toContain('data-glass-size="md"')
    expect(html).toContain('data-glass-shape="rounded"')
    expect(html).toContain('type="checkbox"')
    expect(html).not.toContain('role=')
    expect(html).not.toContain('data-glass-tier')
  })

  it('draws its glass on the webgl2 tier once it can, in a canvas around the box', async () => {
    await render(<GlassCheckbox />)
    await expect.poll(() => box().dataset['glassTier']).toBe('webgl2')
    const canvas = box().querySelector('canvas')
    expect(canvas?.getAttribute('aria-hidden')).toBe('true')
    // md: a 22 px box in a canvas 40 units beside and above it (1/100 of its side each).
    const b = box().getBoundingClientRect()
    const c = canvas?.getBoundingClientRect()
    expect(b.height).toBe(22)
    // (Layout is in 1/64 px.)
    expect(c?.left).toBeCloseTo(b.left - 8.8, 1)
    expect(c?.top).toBeCloseTo(b.top - 8.8, 1)
  })

  it('uncontrolled: a click on the box checks it, once', async () => {
    const changes = vi.fn<(checked: boolean) => void>()
    await render(<GlassCheckbox tier="css" onCheckedChange={changes} />)
    await press()
    expect(input().checked).toBe(true)
    expect(changes.mock.calls).toEqual([[true]])
    await press()
    expect(input().checked).toBe(false)
  })

  it('controlled: the click asks, and the checkbox stays as its owner says', async () => {
    const asked = vi.fn<(checked: boolean) => void>()
    await render(<GlassCheckbox tier="css" checked={false} onCheckedChange={asked} />)
    await press()
    expect(asked.mock.calls).toEqual([[true]])
    await frames()
    expect(input().checked).toBe(false)
  })

  it('controlled: follows its state when the owner changes it', async () => {
    await render(<Owner />)
    await press()
    await expect.poll(() => input().checked).toBe(true)
    await press()
    await expect.poll(() => input().checked).toBe(false)
  })

  it('the glass follows the checked its owner passes, as well as the input (webgl2 tier)', async () => {
    // The glass's frames are run by hand (from before it asks for its first), so it rests when it asks for no more,
    // on any machine.
    const by = byHand()
    mount(<GlassCheckbox checked={false} onCheckedChange={() => {}} />)
    await expect.poll(() => (by.step(), box().dataset['glassTier'])).toBe('webgl2')
    await expect.poll(() => (by.step(), painted())).toBeGreaterThan(0)
    // Come to rest first: while it is still settling, every frame looks at the input again.
    await expect.poll(() => by.step()).toBe(0)
    const empty = painted()
    root?.render(<GlassCheckbox checked onCheckedChange={() => {}} />)
    await expect.poll(() => input().checked).toBe(true)
    await expect.poll(() => (by.step(), empty - painted())).toBeGreaterThan(40)
    root?.render(<GlassCheckbox checked={false} onCheckedChange={() => {}} />)
    await expect.poll(() => input().checked).toBe(false)
    await expect.poll(() => (by.step(), Math.abs(painted() - empty))).toBeLessThan(20)
    by.stop()
  })

  it('submits its name and value with the form while checked, and a reset puts it back', async () => {
    await render(
      <form>
        <GlassCheckbox tier="css" name="remember" value="yes" defaultChecked />
      </form>,
    )
    const form = formOf()
    expect([...new FormData(form).entries()]).toEqual([['remember', 'yes']])
    await press()
    expect([...new FormData(form).entries()]).toEqual([])
    form.reset()
    expect(input().checked).toBe(true)
  })

  it('a label around it checks it once, and so does a click on the box inside that label', async () => {
    await render(
      <label>
        <GlassCheckbox tier="css" />
        <span id="text">Remember this device</span>
      </label>,
    )
    host?.querySelector<HTMLElement>('#text')?.click()
    expect(input().checked).toBe(true)
    await press()
    expect(input().checked).toBe(false)
  })

  it('Space checks it when it has focus', async () => {
    await render(<GlassCheckbox tier="css" />)
    input().focus()
    await userEvent.keyboard(' ')
    expect(input().checked).toBe(true)
  })

  it('gives its colour to the box before the glass draws and where it cannot', async () => {
    expect(renderToString(<GlassCheckbox color="#ff0000" />)).toContain('--glass-checkbox-color:#ff0000')
    await render(<GlassCheckbox color="#ff0000" tier="css" defaultChecked />)
    await expect.poll(() => getComputedStyle(box()).backgroundColor).toBe('rgb(255, 0, 0)')
  })

  it('takes its colour away again when the color prop goes', async () => {
    await render(<Coloured color="#ff0000" />)
    flushSync(() => {
      root?.render(<Coloured />)
    })
    await frames()
    expect(box().style.getPropertyValue('--glass-checkbox-color')).toBe('')
    await expect.poll(() => getComputedStyle(box()).backgroundColor).toBe('rgb(50, 145, 255)')
  })

  it('sizes and rounds its box', async () => {
    await render(<GlassCheckbox tier="css" size="lg" shape="circle" />)
    expect(box().getBoundingClientRect().width).toBe(28)
    expect(getComputedStyle(box()).borderRadius).toBe('50%')
  })

  it('passes className and style to the box, and id, aria and a ref to the input', async () => {
    let ref: HTMLInputElement | null = null
    await render(
      <GlassCheckbox
        id="c"
        aria-label="Remember"
        className="mine"
        style={{ marginLeft: 3 }}
        ref={(node) => {
          ref = node
        }}
      />,
    )
    expect(box().className).toBe('mine')
    expect(box().style.marginLeft).toBe('3px')
    expect(input().id).toBe('c')
    expect(input().getAttribute('aria-label')).toBe('Remember')
    expect(ref).toBe(input())
  })

  it('never checks while disabled, or inside a disabled fieldset, and is dimmed', async () => {
    await render(
      <>
        <GlassCheckbox tier="css" disabled />
        <fieldset disabled>
          <GlassCheckbox tier="css" id="in" />
        </fieldset>
      </>,
    )
    input().click()
    expect(input().checked).toBe(false)
    expect(getComputedStyle(box()).opacity).toBe('0.4')
    const inner = host?.querySelector<HTMLInputElement>('#in')
    inner?.click()
    expect(inner?.checked).toBe(false)
    expect(getComputedStyle(second()).opacity).toBe('0.4')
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

// Their Checkbox's known bug (findings/review/original-repo-code-review.md 5, their #112), written first.
describe('GlassCheckbox, where theirs fails', () => {
  it('without WebGL2 still shows a usable checkbox: an edged box, the colour and a check when checked (their #112)', async () => {
    const { frame, doc } = await withoutWebGL2()
    try {
      await render(<GlassCheckbox />, doc)
      await frames(3)
      const b = box()
      expect(b.dataset['glassTier']).toBe('css')
      expect(b.querySelector('canvas')).toBeNull()
      expect(getComputedStyle(b).boxShadow).toContain('inset')
      expect(getComputedStyle(b, '::after').opacity).toBe('0')
      input().click()
      expect(input().checked).toBe(true)
      // (After its 0.2 s transition.)
      await expect.poll(() => getComputedStyle(b).backgroundColor).toBe('rgb(50, 145, 255)')
      await expect.poll(() => getComputedStyle(b, '::after').opacity).toBe('1')
    } finally {
      root?.unmount()
      root = null
      frame.remove()
    }
  })

  it('a press on the box focuses it with no ring, so the keys work next', async () => {
    await render(<GlassCheckbox tier="css" />)
    const b = box()
    const r = b.getBoundingClientRect()
    b.dispatchEvent(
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
    expect(input().matches(':focus-visible')).toBe(false)
    b.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 3, pointerType: 'mouse', bubbles: true }))
    expect(input().checked).toBe(false)
    await userEvent.keyboard(' ')
    expect(input().checked).toBe(true)
  })
})
