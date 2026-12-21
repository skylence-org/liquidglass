import { useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassInput } from './input.tsx'
import { frames } from './test-helpers.ts'

// What the field looks like and does, as a page that imports glass.css has it. The tests that do not
// look at its glass draw none (tier="css"), so the WebGL of the browser project's other files is not
// slowed by them; one test draws it.
beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
  const style = document.createElement('style')
  style.textContent = '.mine { width: 200px }'
  document.head.append(style)
})

let root: Root | null = null
let host: HTMLElement | null = null
let scene: HTMLCanvasElement | null = null

async function render(node: ReactNode): Promise<void> {
  host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:40px;top:160px'
  document.body.append(host)
  root = createRoot(host)
  const mounted = root
  flushSync(() => {
    mounted.render(node)
  })
  await frames()
}

/**
 * What every test leaves behind is taken away, the mouse too: a press leaves it where it pressed, and the files
 * after this one run in the same page, so glass they draw there would come under it (a fake hover). It waits in
 * the page's top left corner, in the body's margin, where no test draws anything that answers the pointer.
 */
async function tidy(): Promise<void> {
  root?.unmount()
  host?.remove()
  scene?.remove()
  root = null
  host = null
  scene = null
  const corner = document.createElement('div')
  corner.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;z-index:2147483647'
  document.body.append(corner)
  await userEvent.hover(corner)
  corner.remove()
}

afterEach(tidy)

const field = (): HTMLElement => {
  const found = host?.querySelector<HTMLElement>('[data-glass-input]')
  if (found === null || found === undefined) throw new Error('no field')
  return found
}
const input = (): HTMLInputElement => {
  const found = field().querySelector('input')
  if (found === null) throw new Error('no input')
  return found
}
const clear = (): HTMLElement => {
  const found = field().querySelector<HTMLElement>('[data-glass-clear]')
  if (found === null) throw new Error('no clear button')
  return found
}
const formOf = (): HTMLFormElement => {
  const found = host?.querySelector('form')
  if (found === null || found === undefined) throw new Error('no form')
  return found
}

/** A red canvas for the field to draw from. */
function redScene(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 400
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:400px;height:400px'
  const ctx = canvas.getContext('2d')
  if (ctx !== null) {
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, 400, 400)
  }
  document.body.append(canvas)
  return canvas
}

const out = (): boolean => !clear().hasAttribute('aria-hidden') && clear().tabIndex !== -1

/** A field its owner keeps the text of. */
function Owner({ onValue }: { onValue?: (value: string) => void }): ReactNode {
  const [value, setValue] = useState('start')
  return (
    <GlassInput
      tier="css"
      value={value}
      onChange={(event) => {
        setValue(event.currentTarget.value)
        onValue?.(event.currentTarget.value)
      }}
    />
  )
}

describe('server render', () => {
  it('writes the field, its size, and a clear button that is out only with text', () => {
    const empty = renderToString(<GlassInput placeholder="Email" />)
    expect(empty).toContain('data-glass-input')
    expect(empty).toContain('data-glass-size="md"')
    expect(empty).not.toContain('data-filled')
    expect(empty).toMatch(/<button[^>]*aria-hidden="true"/u)
    const filled = renderToString(<GlassInput defaultValue="abc" size="lg" />)
    expect(filled).toContain('data-glass-size="lg"')
    expect(filled).toContain('data-filled=""')
    expect(filled).not.toMatch(/<button[^>]*aria-hidden/u)
  })
})

describe('as a native input', () => {
  it('takes its props, its ref and its type, and the field takes the class', async () => {
    let seen: HTMLInputElement | null = null
    await render(
      <GlassInput
        tier="css"
        className="mine"
        inputClassName="text"
        type="email"
        name="email"
        required
        placeholder="Email"
        ref={(node) => {
          seen = node
        }}
      />,
    )
    expect(input().type).toBe('email')
    expect(input().name).toBe('email')
    expect(input().required).toBe(true)
    expect(input().className).toBe('text')
    expect(seen).toBe(input())
    expect(field().className).toBe('mine')
    expect(field().dataset['glassTier']).toBe('css')
  })

  it('a width class of the page wins over the built-in 18rem (their review 8)', async () => {
    await render(<GlassInput tier="css" className="mine" />)
    expect(field().getBoundingClientRect().width).toBe(200)
  })

  it('is 18rem wide by default, and 32, 40 or 48 px tall by its size', async () => {
    for (const [size, height] of [
      ['sm', 32],
      ['md', 40],
      ['lg', 48],
    ] as const) {
      // eslint-disable-next-line no-await-in-loop
      await render(<GlassInput tier="css" size={size} />)
      expect(field().getBoundingClientRect().width).toBe(288)
      expect(field().getBoundingClientRect().height).toBe(height)
      root?.unmount()
      host?.remove()
    }
  })

  it('moves to another size when the size prop changes', async () => {
    await render(<GlassInput tier="css" size="sm" />)
    expect(field().getBoundingClientRect().height).toBe(32)
    flushSync(() => {
      root?.render(<GlassInput tier="css" size="lg" />)
    })
    await frames()
    expect(field().dataset['glassSize']).toBe('lg')
    expect(field().getBoundingClientRect().height).toBe(48)
  })

  it('shows start and end, and pressing them focuses the text', async () => {
    await render(<GlassInput tier="css" start={<i id="a">@</i>} end={<b id="b">.com</b>} />)
    expect(field().querySelector('[data-glass-start] #a')).not.toBeNull()
    expect(field().querySelector('[data-glass-end] #b')).not.toBeNull()
    await userEvent.click(field().querySelector('#b') as Element)
    expect(document.activeElement).toBe(input())
  })

  it('is controlled: typing goes through onChange, a value set by the owner shows', async () => {
    const heard = vi.fn<(value: string) => void>()
    await render(<Owner onValue={heard} />)
    expect(input().value).toBe('start')
    expect(out()).toBe(true)
    await userEvent.fill(input(), 'typed')
    expect(heard).toHaveBeenLastCalledWith('typed')
    expect(input().value).toBe('typed')
  })

  it('is uncontrolled with defaultValue', async () => {
    await render(<GlassInput tier="css" defaultValue="hello" />)
    expect(input().value).toBe('hello')
    expect(out()).toBe(true)
    await userEvent.fill(input(), 'bye')
    expect(input().value).toBe('bye')
  })
})

describe('the clear button', () => {
  it('is out while there is text and hides when there is none', async () => {
    await render(<GlassInput tier="css" />)
    expect(out()).toBe(false)
    await userEvent.fill(input(), 'abc')
    expect(out()).toBe(true)
    expect(field().dataset['filled']).toBe('')
    await userEvent.fill(input(), '')
    expect(out()).toBe(false)
    expect(field().dataset['filled']).toBeUndefined()
  })

  it('empties a controlled field through onChange, and puts the caret back in it', async () => {
    const heard = vi.fn<(value: string) => void>()
    await render(<Owner onValue={heard} />)
    await userEvent.click(clear())
    expect(heard).toHaveBeenLastCalledWith('')
    expect(input().value).toBe('')
    expect(document.activeElement).toBe(input())
    expect(out()).toBe(false)
  })

  it('empties an uncontrolled field too', async () => {
    await render(<GlassInput tier="css" defaultValue="abc" />)
    await userEvent.click(clear())
    expect(input().value).toBe('')
  })

  it('has the label you give it, and "Clear" without one (their review 8)', async () => {
    await render(<GlassInput tier="css" defaultValue="abc" clearLabel="Effacer" />)
    expect(clear().getAttribute('aria-label')).toBe('Effacer')
    root?.unmount()
    host?.remove()
    await render(<GlassInput tier="css" defaultValue="abc" />)
    expect(clear().getAttribute('aria-label')).toBe('Clear')
  })

  it('is not there with clearable={false}, and is not out on a disabled or read-only field', async () => {
    await render(<GlassInput tier="css" defaultValue="abc" clearable={false} />)
    expect(field().querySelector('[data-glass-clear]')).toBeNull()
    root?.unmount()
    host?.remove()
    await render(<GlassInput tier="css" defaultValue="abc" disabled />)
    expect(out()).toBe(false)
    root?.unmount()
    host?.remove()
    await render(<GlassInput tier="css" defaultValue="abc" readOnly />)
    expect(out()).toBe(false)
  })

  it('carries data-glass-drop, where a droplet plugs in', async () => {
    await render(<GlassInput tier="css" />)
    expect(clear().dataset['glassDrop']).toBe('')
  })
})

describe('forms', () => {
  it('submits its value with the form, and a reset empties it', async () => {
    await render(
      <form>
        <GlassInput tier="css" name="email" />
      </form>,
    )
    const form = formOf()
    await userEvent.fill(input(), 'a@b.c')
    expect(Object.fromEntries(new FormData(form))).toEqual({ email: 'a@b.c' })
    expect(out()).toBe(true)
    form.reset()
    expect(input().value).toBe('')
    // The reset event reaches React a frame or more after it: waited for.
    await expect.poll(out).toBe(false)
  })
})

describe('the webgl2 tier', () => {
  it('draws the field from a backdrop, on one canvas of its own, and takes it off on unmount', async () => {
    scene = redScene()
    await render(<GlassInput backdrop={scene} placeholder="Email" />)
    await expect.poll(() => field().dataset['glassTier']).toBe('webgl2')
    expect(field().querySelectorAll('canvas').length).toBe(1)
    flushSync(() => {
      root?.render(<span />)
    })
    expect(document.querySelectorAll('[data-glass-input]').length).toBe(0)
  })
})

describe('after the tests', () => {
  it('leaves the mouse where nothing the next test draws lies under it', async () => {
    await render(<GlassInput tier="css" defaultValue="abc" />)
    await userEvent.click(clear())
    await tidy()
    // What a test after this one draws in the page: no pointer comes onto it.
    const next = document.createElement('div')
    next.style.cssText = 'position:absolute;left:8px;top:8px;width:600px;height:400px'
    let entered = 0
    next.addEventListener('pointerenter', () => {
      entered++
    })
    document.body.append(next)
    await frames(30)
    next.remove()
    expect(entered).toBe(0)
  })
})
