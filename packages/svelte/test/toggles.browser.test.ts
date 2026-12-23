import { createRawSnippet } from 'svelte'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassCheckbox, GlassSwitch } from '../src/index.ts'
import Inside from './fixtures/Inside.svelte'
import { cleanup, frames, must, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
beforeEach(() => {
  // Off the page's corner, where the pointer of another file may rest.
  document.body.style.padding = '100px'
})
afterEach(async () => {
  await cleanup()
  document.body.style.padding = ''
})

const outer = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-switch], [data-glass-checkbox]'))
const input = (): HTMLInputElement => must(outer().querySelector('input'))
const colour = (): string => outer().getAttribute('style') ?? ''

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
// They take the same props here: one type for both.
const TOGGLES: { name: string; component: typeof GlassCheckbox; press: () => void }[] = [
  {
    name: 'GlassSwitch',
    component: GlassSwitch,
    press: () => {
      drag(10, 10)
    },
  },
  {
    name: 'GlassCheckbox',
    component: GlassCheckbox,
    press: () => {
      input().click()
    },
  },
]

describe.each(TOGGLES)('$name', ({ component, press }) => {
  it('draws its glass on the webgl2 tier once it can, and takes it off when it unmounts', async () => {
    render(component, {})
    await expect.poll(() => outer().dataset['glassTier']).toBe('webgl2')
    const element = outer()
    expect(element.querySelector('canvas')?.getAttribute('aria-hidden')).toBe('true')
    await cleanup()
    expect(element.dataset['glassTier']).toBeUndefined()
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('uncontrolled: a press turns it on, once, and it starts as defaultChecked says', async () => {
    const changes = vi.fn<(checked: boolean) => void>()
    render(component, { tier: 'css', defaultChecked: true, onCheckedChange: changes })
    await frames()
    expect(input().checked).toBe(true)
    press()
    expect(input().checked).toBe(false)
    press()
    await frames()
    expect(input().checked).toBe(true)
    expect(changes.mock.calls).toEqual([[false], [true]])
  })

  it('bound: a press tells its owner, and it follows its owner', async () => {
    const props = reactive<{ tier: 'css'; checked: boolean }>({ tier: 'css', checked: false })
    render(component, props)
    await frames()
    press()
    expect(props.checked).toBe(true)
    await frames()
    expect(input().checked).toBe(true)
    props.checked = false
    await frames()
    expect(input().checked).toBe(false)
  })

  it('bound to a value not set yet, it starts as defaultChecked says and tells its owner', async () => {
    const props = reactive<{ tier: 'css'; defaultChecked: true; checked: boolean | undefined }>({
      tier: 'css',
      defaultChecked: true,
      checked: undefined,
    })
    render(component, props)
    await frames()
    expect(input().checked).toBe(true)
    press()
    expect(props.checked).toBe(false)
  })

  it('bound to a function that refuses, it stays as its owner says', async () => {
    const asked = vi.fn<(checked: boolean) => void>()
    render(component, {
      tier: 'css',
      get checked() {
        return false
      },
      set checked(next: boolean) {
        asked(next)
      },
    })
    await frames()
    press()
    expect(asked.mock.calls).toEqual([[true]])
    await frames()
    expect(input().checked).toBe(false)
  })

  it('submits its name and value with the form while on, and a reset puts it back', async () => {
    const page = render(Inside, {
      tag: 'form',
      component,
      props: { tier: 'css', name: 'wifi', value: 'yes', defaultChecked: true },
    })
    await frames()
    const form = must(page.querySelector('form'))
    expect([...new FormData(form).entries()]).toEqual([['wifi', 'yes']])
    press()
    await frames()
    expect([...new FormData(form).entries()]).toEqual([])
    form.reset()
    await frames()
    expect(input().checked).toBe(true)
  })

  it('a label around it toggles it once, and Space does when it has focus', async () => {
    const page = render(Inside, {
      tag: 'label',
      component,
      props: { tier: 'css' },
      children: createRawSnippet(() => ({ render: () => '<span id="text">Wi-Fi</span>' })),
    })
    await frames()
    must(page.querySelector<HTMLElement>('#text')).click()
    expect(input().checked).toBe(true)
    input().focus()
    await userEvent.keyboard(' ')
    expect(input().checked).toBe(false)
  })

  it('gives class and style outside, the rest and its listeners to the input, which bind:ref has', async () => {
    const heard = vi.fn<() => void>()
    const props = reactive<{ ref: HTMLInputElement | null }>({ ref: null })
    render(
      component,
      Object.assign(props, {
        tier: 'css' as const,
        id: 's',
        class: 'mine',
        style: 'margin-left: 3px',
        onchange: heard,
      }),
    )
    await frames()
    expect(outer().className).toBe('mine')
    expect(outer().style.marginLeft).toBe('3px')
    expect(outer().id).toBe('')
    expect(input().id).toBe('s')
    expect(props.ref).toBe(input())
    press()
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('never turns on while disabled', async () => {
    render(component, { tier: 'css', disabled: true })
    await frames()
    press()
    expect(input().checked).toBe(false)
  })

  it('makes its glass again when an option changes, and not when its owner renders for another reason', async () => {
    const props = reactive<{ size: 'sm' | 'lg'; title: string }>({ size: 'sm', title: 'a' })
    render(component, props)
    await expect.poll(() => outer().dataset['glassTier']).toBe('webgl2')
    const canvas = outer().querySelector('canvas')
    props.title = 'b'
    await frames()
    expect(input().title).toBe('b')
    expect(outer().querySelector('canvas')).toBe(canvas)
    props.size = 'lg'
    await expect.poll(() => outer().querySelector('canvas') !== canvas).toBe(true)
    expect(outer().dataset['glassSize']).toBe('lg')
    await expect.poll(() => outer().querySelectorAll('canvas').length).toBe(1)
  })

  it('follows a new colour, and goes back to the stylesheet without one', async () => {
    const props = reactive<{ tier: 'css'; color: string | undefined }>({ tier: 'css', color: 'red' })
    render(component, props)
    await frames()
    expect(colour()).toContain('red')
    props.color = 'blue'
    await frames()
    expect(colour()).toContain('blue')
    props.color = undefined
    await frames()
    expect(colour()).not.toMatch(/red|blue/u)
  })
})

describe('GlassSwitch', () => {
  it('drags to the other side', async () => {
    render(GlassSwitch, { tier: 'css' })
    await frames()
    drag(20, 60)
    expect(input().checked).toBe(true)
  })
})
