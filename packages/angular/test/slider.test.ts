import { signal } from '@angular/core'
import { FormControl, ReactiveFormsModule } from '@angular/forms'
import { GlassSlider } from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { loadGlassCss, must, onClock, render } from './helpers.ts'

beforeAll(loadGlassCss)
beforeEach(() => {
  document.body.style.cssText = 'padding:100px;width:300px'
})
afterEach(() => {
  document.body.style.cssText = ''
})

const track = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-slider]'))
const input = (): HTMLInputElement => must(track().querySelector('input'))
const head = (): Element | null => document.querySelector('[data-glass-slider-head]')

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
  it('draws its glass on the webgl2 tier once it can, and takes it off when it is destroyed', async () => {
    const fixture = await render('<div lgGlassSlider></div>', [GlassSlider])
    await expect.poll(() => track().dataset['glassTier']).toBe('webgl2')
    const element = track()
    fixture.destroy()
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('uncontrolled: a drag moves it, and says so', async () => {
    const changes = vi.fn<(value: number) => void>()
    const fixture = await render(
      '<div lgGlassSlider tier="css" [defaultValue]="50" (valueChange)="changes($event)"></div>',
      [GlassSlider],
      { changes },
    )
    drag(150, 210)
    await fixture.whenStable()
    expect(input().value).toBe('70')
    expect(changes.mock.calls.at(-1)).toEqual([70])
  })

  it('controlled: the drag asks, and the slider and its value stay where its owner says', async () => {
    const asked = vi.fn<(value: number) => void>()
    await render(
      '<div lgGlassSlider tier="css" [value]="50" showValue (valueChange)="asked($event)"></div>',
      [GlassSlider],
      { asked },
    )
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

  it('controlled: follows its owner, and its value rolls to the new one', async () => {
    const value = signal(20)
    await render('<div lgGlassSlider tier="css" [(value)]="value" showValue label="Volume"></div>', [GlassSlider], {
      value,
    })
    expect(shown()).toBe('20')
    const by = onClock()
    try {
      drag(60, 150)
      expect(value()).toBe(50)
      await by.until(() => shown() === '50')
      value.set(80)
      await by.until(() => shown() === '80')
      expect(input().value).toBe('80')
    } finally {
      by.stop()
    }
  })

  it('a new range moves the value with it, and showValue comes and goes', async () => {
    const max = signal(100)
    const on = signal(false)
    const fixture = await render(
      '<div lgGlassSlider tier="css" [value]="80" [max]="max()" [showValue]="on()"></div>',
      [GlassSlider],
      { max, on },
    )
    expect(head()).toBeNull()
    on.set(true)
    await fixture.whenStable()
    expect(shown()).toBe('80')
    const by = onClock()
    try {
      max.set(60)
      await by.until(() => shown() === '60')
      max.set(100)
      await by.until(() => shown() === '80')
      expect(input().value).toBe('80')
    } finally {
      by.stop()
    }
    on.set(false)
    await fixture.whenStable()
    expect(head()).toBeNull()
  })

  it('submits its name and value with the form, the keys step it, and a reset puts it back', async () => {
    await render(
      '<form><div lgGlassSlider tier="css" name="volume" defaultValue="110" min="100" max="200" step="2"></div></form>',
      [GlassSlider],
    )
    const form = must(document.querySelector('form'))
    expect([...new FormData(form).entries()]).toEqual([['volume', '110']])
    input().focus()
    await userEvent.keyboard('{ArrowRight}')
    expect([...new FormData(form).entries()]).toEqual([['volume', '112']])
    form.reset()
    expect(input().value).toBe('110')
  })

  it('its label names the input, a text or a template', async () => {
    await render(
      `<ng-template #contrast><b>Contrast</b></ng-template>
        <div lgGlassSlider tier="css" label="Brightness"></div>
        <div lgGlassSlider tier="css" id="own" [label]="contrast"></div>`,
      [GlassSlider],
    )
    const [one, two] = [...document.querySelectorAll('label')]
    const inputs = [...document.querySelectorAll('input')]
    expect(one?.textContent).toBe('Brightness')
    expect(inputs[0]?.labels?.[0]).toBe(one)
    expect(two?.querySelector('b')?.textContent).toBe('Contrast')
    expect(two?.htmlFor).toBe('own')
    expect(inputs[1]?.labels?.[0]).toBe(two)
  })

  it('never moves while disabled', async () => {
    await render('<div lgGlassSlider tier="css" disabled [defaultValue]="50"></div>', [GlassSlider])
    drag(150, 280)
    expect(input().value).toBe('50')
  })

  it('works with a reactive form control, the drums too, and one with no value is in the middle', async () => {
    const control = new FormControl<number | null>(20)
    const fixture = await render(
      '<div lgGlassSlider tier="css" showValue [formControl]="control"></div>',
      [GlassSlider, ReactiveFormsModule],
      { control },
    )
    expect(input().value).toBe('20')
    expect(shown()).toBe('20')
    drag(60, 150)
    await fixture.whenStable()
    expect(control.value).toBe(50)
    expect(input().value).toBe('50')
    control.setValue(80)
    await fixture.whenStable()
    expect(input().value).toBe('80')
    control.reset()
    await fixture.whenStable()
    expect(input().value).toBe('50')
  })
})
