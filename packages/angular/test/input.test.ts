import { signal } from '@angular/core'
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms'
import { GlassInput, GlassInputError } from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { backdrop, loadGlassCss, must, removeBackdrops, render } from './helpers.ts'

beforeAll(loadGlassCss)
beforeEach(() => {
  document.body.style.padding = '100px'
})
/** The mouse is left in the page's corner: the files after this one draw glass where a click here left it. */
afterEach(async () => {
  removeBackdrops()
  document.body.style.padding = ''
  const corner = document.createElement('div')
  corner.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;z-index:2147483647'
  document.body.append(corner)
  await userEvent.hover(corner)
  corner.remove()
})

const field = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-input]'))
const input = (): HTMLInputElement => must(field().querySelector('input'))
const clear = (): HTMLElement => must(field().querySelector<HTMLElement>('[data-glass-clear]'))
const pills = (): Element[] => [...document.querySelectorAll('[data-glass-error-pill]')]
const out = (): boolean => !clear().hasAttribute('aria-hidden') && clear().tabIndex !== -1

describe('GlassInput', () => {
  it('leaves its class on the field, and gives the attributes and inputClass to the input', async () => {
    await render('<div lgGlassInput tier="css" class="mine" inputClass="text" type="email" required></div>', [
      GlassInput,
    ])
    expect(field().className).toBe('mine')
    expect(input().className).toBe('text')
    expect(input().type).toBe('email')
    expect(input().required).toBe(true)
  })

  it('shows its start and end, and pressing them focuses the text', async () => {
    await render(
      `<ng-template #at><i id="a">&#64;</i></ng-template><ng-template #com><b id="b">.com</b></ng-template>
        <div lgGlassInput tier="css" [start]="at" [end]="com"></div>`,
      [GlassInput],
    )
    expect(field().querySelector('[data-glass-start] #a')).not.toBeNull()
    await userEvent.click(must(field().querySelector('[data-glass-end] #b')))
    expect(document.activeElement).toBe(input())
  })

  it('controlled: typing and the clear button tell the owner, and what the owner sets shows', async () => {
    const value = signal('start')
    const fixture = await render('<div lgGlassInput tier="css" [(value)]="value"></div>', [GlassInput], { value })
    expect(input().value).toBe('start')
    expect(out()).toBe(true)
    await userEvent.fill(input(), 'typed')
    expect(value()).toBe('typed')
    value.set('set')
    await fixture.whenStable()
    expect(input().value).toBe('set')
    await userEvent.click(clear())
    await fixture.whenStable()
    expect(value()).toBe('')
    expect(input().value).toBe('')
    expect(document.activeElement).toBe(input())
    expect(out()).toBe(false)
  })

  it('has the caret after the text it starts with, once it is focused', async () => {
    await render(
      `<div lgGlassInput tier="css" id="own" defaultValue="mine"></div>
        <div lgGlassInput tier="css" id="kept" [value]="'yours'"></div>`,
      [GlassInput],
    )
    const carets = ['own', 'kept'].map((id) => {
      const node = must(document.querySelector<HTMLInputElement>(`#${id}`))
      node.focus()
      return node.selectionStart
    })
    expect(carets).toEqual([4, 5])
  })

  it('controlled: text its owner refuses does not stay', async () => {
    const asked = vi.fn<(value: string) => void>()
    const fixture = await render(
      `<div lgGlassInput tier="css" [value]="'kept'" (valueChange)="asked($event)"></div>`,
      [GlassInput],
      { asked },
    )
    await userEvent.fill(input(), 'other')
    await fixture.whenStable()
    expect(asked).toHaveBeenLastCalledWith('other')
    expect(input().value).toBe('kept')
  })

  it('controlled: a number is left as it is typed while it means the same', async () => {
    const value = signal(1)
    const fixture = await render(
      '<div lgGlassInput tier="css" type="number" [value]="value()" (valueChange)="value.set(+$event)"></div>',
      [GlassInput],
      { value },
    )
    await userEvent.fill(input(), '1.50')
    await fixture.whenStable()
    expect(value()).toBe(1.5)
    expect(input().value).toBe('1.50')
  })

  it('uncontrolled: starts at defaultValue, submits with the form, and a reset puts it back', async () => {
    await render('<form><div lgGlassInput tier="css" name="who" defaultValue="hello"></div></form>', [GlassInput])
    const form = must(document.querySelector('form'))
    expect(input().value).toBe('hello')
    await userEvent.fill(input(), 'bye')
    expect(Object.fromEntries(new FormData(form))).toEqual({ who: 'bye' })
    await userEvent.click(clear())
    expect(input().value).toBe('')
    form.reset()
    expect(input().value).toBe('hello')
    await expect.poll(out).toBe(true)
  })

  it('has the clear button named as told, none with clearable false, and one that works when it is back', async () => {
    const clearable = signal(true)
    const fixture = await render(
      '<div lgGlassInput tier="css" clearLabel="Effacer" [clearable]="clearable()" defaultValue="text"></div>',
      [GlassInput],
      { clearable },
    )
    expect(clear().getAttribute('aria-label')).toBe('Effacer')
    clearable.set(false)
    await fixture.whenStable()
    expect(field().querySelector('[data-glass-clear]')).toBeNull()
    clearable.set(true)
    await fixture.whenStable()
    await userEvent.click(clear())
    expect(input().value).toBe('')
  })

  it('draws itself from a backdrop that comes later, and takes the glass off when it is destroyed', async () => {
    const source = signal<HTMLCanvasElement | null>(null)
    const fixture = await render('<div lgGlassInput [backdrop]="source()"></div>', [GlassInput], { source })
    expect(field().dataset['glassTier']).toBe('css')
    source.set(backdrop())
    await expect.poll(() => field().dataset['glassTier']).toBe('webgl2')
    const element = field()
    expect(element.querySelectorAll('canvas').length).toBe(1)
    fixture.destroy()
    expect(element.querySelector('canvas')).toBeNull()
    expect(element.dataset['glassTier']).toBeUndefined()
  })

  it('keeps its glass when optics written in place say the same, and makes it again when they do not', async () => {
    const optics = signal({ saturation: 1 })
    const fixture = await render('<div lgGlassInput [backdrop]="scene" [optics]="optics()"></div>', [GlassInput], {
      scene: backdrop(),
      optics,
    })
    await expect.poll(() => field().dataset['glassTier']).toBe('webgl2')
    const canvas = field().querySelector('canvas')
    optics.set({ saturation: 1 })
    await fixture.whenStable()
    expect(field().querySelector('canvas')).toBe(canvas)
    optics.set({ saturation: 2 })
    await fixture.whenStable()
    expect(field().querySelector('canvas')).not.toBe(canvas)
  })

  it('works with a reactive form control: its value, its check, its disabled state and a reset', async () => {
    const control = new FormControl('start', { nonNullable: true, validators: [Validators.minLength(3)] })
    const fixture = await render(
      '<div lgGlassInput tier="css" [formControl]="control"></div>',
      [GlassInput, ReactiveFormsModule],
      { control },
    )
    expect(input().value).toBe('start')
    expect(out()).toBe(true)
    await userEvent.fill(input(), 'ab')
    await fixture.whenStable()
    expect(control.value).toBe('ab')
    expect(control.valid).toBe(false)
    expect(input().value).toBe('ab')
    control.setValue('set')
    await fixture.whenStable()
    expect(input().value).toBe('set')
    control.disable()
    await fixture.whenStable()
    expect(input().disabled).toBe(true)
    control.reset()
    await fixture.whenStable()
    expect(input().value).toBe('start')
  })

  it('works with ngModel', async () => {
    const name = signal('Ada')
    const fixture = await render('<div lgGlassInput tier="css" [(ngModel)]="name"></div>', [GlassInput, FormsModule], {
      name,
    })
    await expect.poll(() => input().value).toBe('Ada')
    await userEvent.fill(input(), 'Grace')
    await fixture.whenStable()
    expect(name()).toBe('Grace')
    expect(input().value).toBe('Grace')
  })
})

describe('GlassInputError', () => {
  it('shows a pill on a failed submit, describes the input, tells the owner, and goes with the component', async () => {
    const shown = vi.fn<(shown: boolean) => void>()
    const fixture = await render(
      `<form>
        <div lgGlassInput tier="css" required aria-label="Email" name="email"></div>
        <div lgGlassInputError match="valueMissing" [hideAfter]="0" (shownChange)="shown($event)">Enter your email.</div>
      </form>`,
      [GlassInput, GlassInputError],
      { shown },
    )
    expect(pills()).toHaveLength(0)
    must(document.querySelector('form')).requestSubmit()
    expect(pills().map((pill) => pill.textContent)).toEqual(['Enter your email.'])
    expect(input().getAttribute('aria-describedby')).not.toBeNull()
    expect(shown).toHaveBeenLastCalledWith(true)
    await userEvent.fill(input(), 'a@b.c')
    expect(shown).toHaveBeenLastCalledWith(false)
    await userEvent.fill(input(), '')
    must(document.querySelector('form')).requestSubmit()
    fixture.destroy()
    expect(pills()).toHaveLength(0)
  })
})
