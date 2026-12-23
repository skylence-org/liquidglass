import { signal } from '@angular/core'
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms'
import { GlassCheckbox, GlassSwitch } from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { loadGlassCss, must, render } from './helpers.ts'

beforeAll(loadGlassCss)
beforeEach(() => {
  // Off the page's corner, where the pointer of another file may rest.
  document.body.style.padding = '100px'
})
afterEach(() => {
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

const imports = [GlassCheckbox, GlassSwitch, FormsModule, ReactiveFormsModule]

// What they do is the same on either tier: the tests that do not look at the glass draw none (tier="css").
const TOGGLES = [
  {
    name: 'GlassSwitch',
    toggle: (inputs: string) => `<span lgGlassSwitch ${inputs}></span>`,
    press: () => {
      drag(10, 10)
    },
  },
  {
    name: 'GlassCheckbox',
    toggle: (inputs: string) => `<span lgGlassCheckbox ${inputs}></span>`,
    press: () => {
      input().click()
    },
  },
]

describe.each(TOGGLES)('$name', ({ toggle, press }) => {
  it('draws its glass on the webgl2 tier once it can, and takes it off when it is destroyed', async () => {
    const fixture = await render(toggle(''), imports)
    await expect.poll(() => outer().dataset['glassTier']).toBe('webgl2')
    const element = outer()
    expect(element.querySelector('canvas')?.getAttribute('aria-hidden')).toBe('true')
    fixture.destroy()
    expect(element.dataset['glassTier']).toBeUndefined()
    expect(element.querySelector('canvas')).toBeNull()
  })

  it('uncontrolled: a press turns it on, once, and it starts as defaultChecked says', async () => {
    const changes = vi.fn<(checked: boolean) => void>()
    const fixture = await render(toggle('tier="css" defaultChecked (checkedChange)="changes($event)"'), imports, {
      changes,
    })
    expect(input().checked).toBe(true)
    press()
    await fixture.whenStable()
    expect(input().checked).toBe(false)
    press()
    await fixture.whenStable()
    expect(input().checked).toBe(true)
    expect(changes.mock.calls).toEqual([[false], [true]])
  })

  it('controlled: the press asks, and it stays as its owner says', async () => {
    const asked = vi.fn<(checked: boolean) => void>()
    const fixture = await render(toggle('tier="css" [checked]="false" (checkedChange)="asked($event)"'), imports, {
      asked,
    })
    press()
    expect(asked.mock.calls).toEqual([[true]])
    await fixture.whenStable()
    expect(input().checked).toBe(false)
    press()
    expect(asked.mock.calls).toEqual([[true], [true]])
  })

  it('controlled: follows its owner, who keeps it with [(checked)]', async () => {
    const on = signal(false)
    const fixture = await render(toggle('tier="css" [(checked)]="on"'), imports, { on })
    press()
    expect(on()).toBe(true)
    await fixture.whenStable()
    expect(input().checked).toBe(true)
    on.set(false)
    await fixture.whenStable()
    expect(input().checked).toBe(false)
  })

  it('submits its name and value with the form while on, and a reset puts it back', async () => {
    await render(`<form>${toggle('tier="css" name="wifi" value="yes" defaultChecked')}</form>`, [
      GlassCheckbox,
      GlassSwitch,
    ])
    const form = must(document.querySelector('form'))
    expect([...new FormData(form).entries()]).toEqual([['wifi', 'yes']])
    press()
    expect([...new FormData(form).entries()]).toEqual([])
    form.reset()
    expect(input().checked).toBe(true)
  })

  it('a label around it toggles it once, and Space does when it has focus', async () => {
    await render(`<label>${toggle('tier="css"')}<span id="text">Wi-Fi</span></label>`, imports)
    must(document.querySelector<HTMLElement>('#text')).click()
    expect(input().checked).toBe(true)
    input().focus()
    await userEvent.keyboard(' ')
    expect(input().checked).toBe(false)
  })

  it('leaves class, style and listeners outside, and gives the attributes to the input', async () => {
    const heard = vi.fn<(checked: boolean) => void>()
    const title = signal('a')
    const fixture = await render(
      toggle(
        `tier="css" id="s" class="mine" style="margin-left:3px" aria-label="Wi-Fi" [title]="title()"
          [inputAttributes]="{ 'data-mine': title() }" (change)="heard($any($event.target).checked)"`,
      ),
      imports,
      { heard, title },
    )
    expect(outer().className).toBe('mine')
    expect(outer().style.marginLeft).toBe('3px')
    expect(outer().id).toBe('')
    expect(outer().hasAttribute('aria-label')).toBe(false)
    expect(input().id).toBe('s')
    expect(input().getAttribute('aria-label')).toBe('Wi-Fi')
    title.set('b')
    await fixture.whenStable()
    expect(input().title).toBe('b')
    expect(input().dataset['mine']).toBe('b')
    press()
    expect(heard.mock.calls).toEqual([[true]])
  })

  it('never turns on while disabled', async () => {
    await render(toggle('tier="css" disabled'), imports)
    press()
    expect(input().checked).toBe(false)
  })

  it('makes its glass again when an option changes, and not when another input does', async () => {
    const size = signal('sm')
    const title = signal('a')
    const fixture = await render(toggle('[size]="size()" [title]="title()"'), imports, { size, title })
    await expect.poll(() => outer().dataset['glassTier']).toBe('webgl2')
    const canvas = outer().querySelector('canvas')
    title.set('b')
    await fixture.whenStable()
    expect(input().title).toBe('b')
    expect(outer().querySelector('canvas')).toBe(canvas)
    size.set('lg')
    await fixture.whenStable()
    expect(outer().querySelector('canvas')).not.toBe(canvas)
    expect(outer().dataset['glassSize']).toBe('lg')
    expect(outer().querySelectorAll('canvas').length).toBe(1)
  })

  it('works with a reactive form control: its value, its disabled state, a reset and touched', async () => {
    const control = new FormControl(true, { nonNullable: true })
    const fixture = await render(toggle('tier="css" [formControl]="control"'), imports, { control })
    expect(input().checked).toBe(true)
    press()
    await fixture.whenStable()
    expect(control.value).toBe(false)
    expect(input().checked).toBe(false)
    control.reset()
    await fixture.whenStable()
    expect(input().checked).toBe(true)
    control.disable()
    await fixture.whenStable()
    expect(input().disabled).toBe(true)
    control.enable()
    await fixture.whenStable()
    expect(input().disabled).toBe(false)
    expect(control.touched).toBe(false)
    input().dispatchEvent(new FocusEvent('blur'))
    expect(control.touched).toBe(true)
  })

  it('works with ngModel', async () => {
    const on = signal(true)
    const fixture = await render(toggle('tier="css" [(ngModel)]="on"'), imports, { on })
    await expect.poll(() => input().checked).toBe(true)
    press()
    await fixture.whenStable()
    expect(on()).toBe(false)
    expect(input().checked).toBe(false)
  })
})

describe('GlassSwitch', () => {
  it('drags to the other side', async () => {
    await render('<span lgGlassSwitch tier="css"></span>', imports)
    drag(20, 60)
    expect(input().checked).toBe(true)
  })
})
