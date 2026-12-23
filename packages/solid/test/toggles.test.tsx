import { createSignal, type JSX } from 'solid-js'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassCheckbox, GlassSwitch } from '../src/index.ts'
import { cleanup, frames, loadGlassCss, mount, must, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
})
beforeEach(() => {
  // Off the page's corner, where the pointer of another file may rest.
  document.body.style.padding = '100px'
})
afterEach(() => {
  cleanup()
  document.body.style.padding = ''
})

const outer = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-switch], [data-glass-checkbox]'))
const input = (): HTMLInputElement => must(outer().querySelector('input'))

/** A pointer on the track of the switch: down at `from` (CSS px from its left edge), moved to `to`, let go, and the click a mouse sends. */
function drag(from: number, to: number): void {
  const t = outer()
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
  t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
}

// What they do is the same on either tier: the tests that do not look at the glass draw none (tier="css").
const TOGGLES = [
  {
    name: 'GlassSwitch',
    // The two take the same props here.
    Toggle: GlassSwitch,
    press: () => {
      drag(10, 10)
    },
  },
  {
    name: 'GlassCheckbox',
    Toggle: GlassCheckbox,
    press: () => {
      input().click()
    },
  },
]

describe.each(TOGGLES)('$name', ({ Toggle, press }) => {
  it('draws its glass on the webgl2 tier once it can, and takes it off when it unmounts', async () => {
    const page = await mount(() => <Toggle />)
    await expect.poll(() => outer().dataset['glassTier']).toBe('webgl2')
    const element = outer()
    expect(element.querySelector('canvas')?.getAttribute('aria-hidden')).toBe('true')
    unmount()
    expect(page.innerHTML).toBe('')
    expect(element.dataset['glassTier']).toBeUndefined()
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('uncontrolled: a press turns it on, once, and it starts as defaultChecked says', async () => {
    const changes = vi.fn<(checked: boolean) => void>()
    await mount(() => <Toggle tier="css" defaultChecked onCheckedChange={changes} />)
    expect(input().checked).toBe(true)
    press()
    expect(input().checked).toBe(false)
    press()
    expect(input().checked).toBe(true)
    expect(changes.mock.calls).toEqual([[false], [true]])
  })

  it('controlled: the press asks, and it stays as its owner says', async () => {
    const asked = vi.fn<(checked: boolean) => void>()
    await mount(() => <Toggle tier="css" checked={false} onCheckedChange={asked} />)
    press()
    expect(asked.mock.calls).toEqual([[true]])
    await frames()
    expect(input().checked).toBe(false)
    press()
    expect(asked.mock.calls).toEqual([[true], [true]])
  })

  it('controlled: follows its owner', async () => {
    const [on, setOn] = createSignal(false)
    await mount(() => <Toggle tier="css" checked={on()} onCheckedChange={(next) => void setOn(next)} />)
    press()
    expect(on()).toBe(true)
    await frames()
    expect(input().checked).toBe(true)
    setOn(false)
    expect(input().checked).toBe(false)
  })

  it('submits its name and value with the form while on, and a reset puts it back', async () => {
    const page = await mount(() => (
      <form>
        <Toggle tier="css" name="wifi" value="yes" defaultChecked />
      </form>
    ))
    const form = must(page.querySelector('form'))
    expect([...new FormData(form).entries()]).toEqual([['wifi', 'yes']])
    press()
    expect([...new FormData(form).entries()]).toEqual([])
    form.reset()
    expect(input().checked).toBe(true)
  })

  it('a label around it toggles it once, and Space does when it has focus', async () => {
    const page = await mount(() => (
      <label>
        <Toggle tier="css" />
        <span id="text">Wi-Fi</span>
      </label>
    ))
    must(page.querySelector<HTMLElement>('#text')).click()
    expect(input().checked).toBe(true)
    input().focus()
    await userEvent.keyboard(' ')
    expect(input().checked).toBe(false)
  })

  it('gives class and style outside, the rest, its listeners and the ref to the input', async () => {
    // oxlint-disable-next-line no-unassigned-vars -- Solid's compiler assigns it, from the ref attribute
    let held: HTMLInputElement | undefined
    const heard = vi.fn<(checked: boolean) => void>()
    const [other, setOther] = createSignal(false)
    await mount(() => (
      <Toggle
        tier="css"
        ref={held}
        id="s"
        class="mine"
        classList={{ other: other() }}
        style={{ 'margin-left': '3px' }}
        onChange={(event) => {
          heard(event.currentTarget.checked)
        }}
      />
    ))
    expect(outer().className).toBe('mine')
    expect(outer().style.marginLeft).toBe('3px')
    expect(outer().id).toBe('')
    expect(input().id).toBe('s')
    expect(held).toBe(input())
    setOther(true)
    expect(outer().className).toBe('mine other')
    press()
    expect(heard.mock.calls).toEqual([[true]])
  })

  it('hears a listener given with its data, as Solid takes one', async () => {
    const heard = vi.fn<(data: string, type: string) => void>()
    const listener = (data: string, event: Event): void => {
      heard(data, event.type)
    }
    await mount(() => <Toggle tier="css" onChange={[listener, 'data']} />)
    press()
    expect(heard.mock.calls).toEqual([['data', 'change']])
  })

  it('never turns on while disabled', async () => {
    await mount(() => <Toggle tier="css" disabled />)
    press()
    expect(input().checked).toBe(false)
  })

  it('makes its glass again when an option changes, and not when another prop does or one says the same', async () => {
    const [size, setSize] = createSignal<'sm' | 'lg'>('sm')
    const [other, setOther] = createSignal('a')
    await mount(() => <Toggle size={size()} title={other()} refraction={other().length} />)
    await expect.poll(() => outer().dataset['glassTier']).toBe('webgl2')
    const canvas = outer().querySelector('canvas')
    setOther('b')
    await frames()
    expect(input().title).toBe('b')
    expect(outer().querySelector('canvas')).toBe(canvas)
    setSize('lg')
    expect(outer().querySelector('canvas')).not.toBe(canvas)
    expect(outer().dataset['glassSize']).toBe('lg')
    expect(outer().querySelectorAll('canvas').length).toBe(1)
  })
})

describe('GlassSwitch', () => {
  it('drags to the other side', async () => {
    await mount((): JSX.Element => <GlassSwitch tier="css" />)
    drag(20, 60)
    expect(input().checked).toBe(true)
  })
})
