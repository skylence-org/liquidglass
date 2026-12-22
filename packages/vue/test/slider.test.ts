import { h, ref } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassSlider } from '../src/index.ts'
import { cleanup, mount, must, onClock, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
beforeEach(() => {
  document.body.style.cssText = 'padding:100px;width:300px'
})
afterEach(() => {
  cleanup()
  document.body.style.cssText = ''
})

const track = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-slider]'))
const input = (): HTMLInputElement => must(track().querySelector('input'))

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

/** The digits the counter shows: in each column, the one seen. */
const shown = (): string =>
  [...document.querySelectorAll<HTMLElement>('[data-glass-slider-value] [data-reel="col"]')]
    .map((col) =>
      [...col.querySelectorAll<HTMLElement>('[data-reel="digit"]')]
        .filter((d) => d.style.opacity === '1')
        .map((d) => d.textContent)
        .join(''),
    )
    .join('')

describe('GlassSlider', () => {
  it('draws its glass on the webgl2 tier once it can, and takes it off when it unmounts', async () => {
    const page = await mount(() => h(GlassSlider))
    await expect.poll(() => track().dataset['glassTier']).toBe('webgl2')
    const element = track()
    unmount()
    expect(page.innerHTML).toBe('')
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('uncontrolled: a drag moves it, and says so', async () => {
    const changes = vi.fn<(value: number) => void>()
    await mount(() => h(GlassSlider, { tier: 'css', defaultValue: 50, onValueChange: changes }))
    drag(150, 210)
    expect(input().value).toBe('70')
    expect(changes.mock.calls.at(-1)).toEqual([70])
  })

  it('controlled: the drag asks, and the slider and its value stay where its owner says', async () => {
    const asked = vi.fn<(value: number) => void>()
    await mount(() => h(GlassSlider, { tier: 'css', value: 50, showValue: true, onValueChange: asked }))
    const by = onClock()
    try {
      drag(150, 210)
      expect(asked).toHaveBeenLastCalledWith(70)
      await by.until(() => input().value === '50')
      await by.until(() => shown() === '50')
    } finally {
      by.stop()
    }
  })

  it('controlled: follows its owner (v-model:value), and its value rolls to the new one', async () => {
    const value = ref(20)
    await mount(() =>
      h(GlassSlider, {
        tier: 'css',
        value: value.value,
        'onUpdate:value': (next: number) => {
          value.value = next
        },
        showValue: true,
        label: 'Volume',
      }),
    )
    expect(shown()).toBe('20')
    const by = onClock()
    try {
      drag(60, 150)
      expect(value.value).toBe(50)
      await by.until(() => shown() === '50')
      value.value = 80
      await by.until(() => shown() === '80')
      expect(input().value).toBe('80')
    } finally {
      by.stop()
    }
  })

  it('submits its name and value with the form, the keys step it, and a reset puts it back', async () => {
    const page = await mount(() =>
      h('form', [h(GlassSlider, { tier: 'css', name: 'volume', defaultValue: 110, min: 100, max: 200, step: 2 })]),
    )
    const form = must(page.querySelector('form'))
    expect([...new FormData(form).entries()]).toEqual([['volume', '110']])
    input().focus()
    await userEvent.keyboard('{ArrowRight}')
    expect([...new FormData(form).entries()]).toEqual([['volume', '112']])
    form.reset()
    expect(input().value).toBe('110')
  })

  it('its label names the input, written by the prop or the slot', async () => {
    const page = await mount(() => [
      h(GlassSlider, { tier: 'css', label: 'Brightness' }),
      h(GlassSlider, { tier: 'css', id: 'own' }, { label: () => h('b', 'Contrast') }),
    ])
    const [one, two] = [...page.querySelectorAll('label')]
    const inputs = [...page.querySelectorAll('input')]
    expect(one?.textContent).toBe('Brightness')
    expect(inputs[0]?.labels?.[0]).toBe(one)
    expect(two?.innerHTML).toBe('<b>Contrast</b>')
    expect(two?.htmlFor).toBe('own')
    expect(inputs[1]?.labels?.[0]).toBe(two)
  })

  it('has its value on the page before any script, and a ref to the component has the input', async () => {
    const html = await renderToString(h(GlassSlider, { defaultValue: 30, showValue: true }))
    expect(html).toMatch(/data-glass-slider-value[^>]*>30</u)
    const held = ref<{ input: HTMLInputElement | null } | null>(null)
    await mount(() => h(GlassSlider, { tier: 'css', ref: held }))
    expect(held.value?.input).toBe(input())
  })

  it('never moves while disabled', async () => {
    await mount(() => h(GlassSlider, { tier: 'css', disabled: true, defaultValue: 50 }))
    drag(150, 280)
    expect(input().value).toBe('50')
  })
})
