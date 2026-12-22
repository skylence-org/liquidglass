import { h, ref, type VNode } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassCheckbox, GlassSwitch } from '../src/index.ts'
import { cleanup, frames, mount, must, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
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
] as const

describe.each(TOGGLES)('$name', ({ component, press }) => {
  // The two take the same props here; h() cannot be called with either of two component types.
  const made = (props: object): VNode => h(component as typeof GlassSwitch, props)

  it('draws its glass on the webgl2 tier once it can, and takes it off when it unmounts', async () => {
    const page = await mount(() => made({}))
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
    await mount(() => made({ tier: 'css', defaultChecked: true, onCheckedChange: changes }))
    expect(input().checked).toBe(true)
    press()
    expect(input().checked).toBe(false)
    press()
    expect(input().checked).toBe(true)
    expect(changes.mock.calls).toEqual([[false], [true]])
  })

  it('controlled: the press asks, and it stays as its owner says', async () => {
    const asked = vi.fn<(checked: boolean) => void>()
    await mount(() => made({ tier: 'css', checked: false, onCheckedChange: asked }))
    press()
    expect(asked.mock.calls).toEqual([[true]])
    await frames()
    expect(input().checked).toBe(false)
  })

  it('controlled: follows its owner, who keeps it with v-model:checked', async () => {
    const on = ref(false)
    await mount(() =>
      made({
        tier: 'css',
        checked: on.value,
        'onUpdate:checked': (next: boolean) => {
          on.value = next
        },
      }),
    )
    press()
    expect(on.value).toBe(true)
    await frames()
    expect(input().checked).toBe(true)
    on.value = false
    await frames()
    expect(input().checked).toBe(false)
  })

  it('submits its name and value with the form while on, and a reset puts it back', async () => {
    const page = await mount(() => h('form', [made({ tier: 'css', name: 'wifi', value: 'yes', defaultChecked: true })]))
    const form = must(page.querySelector('form'))
    expect([...new FormData(form).entries()]).toEqual([['wifi', 'yes']])
    press()
    expect([...new FormData(form).entries()]).toEqual([])
    form.reset()
    expect(input().checked).toBe(true)
  })

  it('a label around it toggles it once, and Space does when it has focus', async () => {
    const page = await mount(() => h('label', [made({ tier: 'css' }), h('span', { id: 'text' }, 'Wi-Fi')]))
    must(page.querySelector<HTMLElement>('#text')).click()
    expect(input().checked).toBe(true)
    input().focus()
    await userEvent.keyboard(' ')
    expect(input().checked).toBe(false)
  })

  it('gives class and style outside, the rest and its listeners to the input, which a ref has', async () => {
    const held = ref<{ input: HTMLInputElement | null } | null>(null)
    const heard = vi.fn<() => void>()
    await mount(() =>
      made({ tier: 'css', id: 's', class: 'mine', style: { marginLeft: '3px' }, ref: held, onChange: heard }),
    )
    expect(outer().className).toBe('mine')
    expect(outer().style.marginLeft).toBe('3px')
    expect(outer().id).toBe('')
    expect(input().id).toBe('s')
    expect(held.value?.input).toBe(input())
    press()
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('never turns on while disabled', async () => {
    await mount(() => made({ tier: 'css', disabled: true }))
    press()
    expect(input().checked).toBe(false)
  })

  it('makes its glass again when an option changes, and not when its owner renders for another reason', async () => {
    const size = ref<'sm' | 'lg'>('sm')
    const other = ref('a')
    await mount(() => made({ size: size.value, title: other.value }))
    await expect.poll(() => outer().dataset['glassTier']).toBe('webgl2')
    const canvas = outer().querySelector('canvas')
    other.value = 'b'
    await frames()
    expect(input().title).toBe('b')
    expect(outer().querySelector('canvas')).toBe(canvas)
    size.value = 'lg'
    await expect.poll(() => outer().querySelector('canvas') !== canvas).toBe(true)
    expect(outer().dataset['glassSize']).toBe('lg')
    await expect.poll(() => outer().querySelectorAll('canvas').length).toBe(1)
  })
})

describe('GlassSwitch', () => {
  it('drags to the other side', async () => {
    await mount(() => h(GlassSwitch, { tier: 'css' }))
    drag(20, 60)
    expect(input().checked).toBe(true)
  })
})
