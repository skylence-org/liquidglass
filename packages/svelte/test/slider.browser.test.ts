import { createRawSnippet } from 'svelte'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassSlider } from '../src/index.ts'
import Inside from './fixtures/Inside.svelte'
import { cleanup, frames, must, onClock, render, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
beforeEach(() => {
  document.body.style.cssText = 'padding:100px;width:300px'
})
afterEach(async () => {
  await cleanup()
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
    render(GlassSlider, {})
    await expect.poll(() => track().dataset['glassTier']).toBe('webgl2')
    const element = track()
    await cleanup()
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('uncontrolled: a drag moves it, and says so', async () => {
    const changes = vi.fn<(value: number) => void>()
    render(GlassSlider, { tier: 'css', defaultValue: 50, onValueChange: changes })
    await frames()
    drag(150, 210)
    expect(input().value).toBe('70')
    expect(changes.mock.calls.at(-1)).toEqual([70])
  })

  it('bound to a function that refuses, the slider and its value stay where its owner says', async () => {
    const asked = vi.fn<(value: number) => void>()
    render(GlassSlider, {
      tier: 'css',
      showValue: true,
      get value() {
        return 50
      },
      set value(next: number) {
        asked(next)
      },
    })
    await frames()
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

  it('bound: tells its owner and follows it, and its value rolls to the new one', async () => {
    const props = reactive({ tier: 'css' as const, value: 20, showValue: true, label: 'Volume' })
    render(GlassSlider, props)
    await frames()
    expect(shown()).toBe('20')
    const by = onClock()
    try {
      drag(60, 150)
      expect(props.value).toBe(50)
      await by.until(() => shown() === '50')
      props.value = 80
      await by.until(() => shown() === '80')
      expect(input().value).toBe('80')
    } finally {
      by.stop()
    }
  })

  it('submits its name and value with the form, the keys step it, and a reset puts it back', async () => {
    const page = render(Inside, {
      tag: 'form',
      component: GlassSlider,
      props: { tier: 'css', name: 'volume', defaultValue: 110, min: 100, max: 200, step: 2 },
    })
    await frames()
    const form = must(page.querySelector('form'))
    expect([...new FormData(form).entries()]).toEqual([['volume', '110']])
    input().focus()
    await userEvent.keyboard('{ArrowRight}')
    expect([...new FormData(form).entries()]).toEqual([['volume', '112']])
    form.reset()
    await frames()
    expect(input().value).toBe('110')
  })

  it('its label names the input, given as text or as a snippet', async () => {
    const text = render(GlassSlider, { tier: 'css', label: 'Brightness' })
    const own = render(GlassSlider, {
      tier: 'css',
      id: 'own',
      label: createRawSnippet(() => ({ render: () => '<b>Contrast</b>' })),
    })
    await frames()
    const one = must(text.querySelector('label'))
    const two = must(own.querySelector('label'))
    expect(one.textContent).toBe('Brightness')
    expect(text.querySelector('input')?.labels?.[0]).toBe(one)
    expect(two.textContent).toBe('Contrast')
    expect(two.htmlFor).toBe('own')
    expect(own.querySelector('input')?.labels?.[0]).toBe(two)
  })

  it('never moves while disabled', async () => {
    render(GlassSlider, { tier: 'css', disabled: true, defaultValue: 50 })
    await frames()
    drag(150, 280)
    expect(input().value).toBe('50')
  })
})
