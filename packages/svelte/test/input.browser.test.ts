import { createRawSnippet } from 'svelte'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassInput } from '../src/index.ts'
import Field from './fixtures/Field.svelte'
import Inside from './fixtures/Inside.svelte'
import OverField from './fixtures/OverField.svelte'
import { cleanup, frames, must, render, scene, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
beforeEach(() => {
  document.body.style.padding = '100px'
})
/** The mouse is left in the page's corner: the files after this one draw glass where a click here left it. */
afterEach(async () => {
  await cleanup()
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
  it('gives its class to the field, the rest to the input, which bind:ref has', async () => {
    const props = reactive<{ ref: HTMLInputElement | null }>({ ref: null })
    render(
      GlassInput,
      Object.assign(props, { tier: 'css' as const, class: 'mine', inputClass: 'text', type: 'email', required: true }),
    )
    await frames()
    expect(field().className).toBe('mine')
    expect(input().className).toBe('text')
    expect(input().type).toBe('email')
    expect(input().required).toBe(true)
    expect(props.ref).toBe(input())
  })

  it('shows its start and end snippets, and pressing them focuses the text', async () => {
    render(GlassInput, {
      tier: 'css',
      start: createRawSnippet(() => ({ render: () => '<i id="a">@</i>' })),
      end: createRawSnippet(() => ({ render: () => '<b id="b">.com</b>' })),
    })
    await frames()
    expect(field().querySelector('[data-glass-start] #a')).not.toBeNull()
    await userEvent.click(must(field().querySelector('[data-glass-end] #b')))
    expect(document.activeElement).toBe(input())
  })

  it('bound: typing and the clear button tell the owner, and what the owner sets shows', async () => {
    const props = reactive({ tier: 'css' as const, value: 'start' })
    render(GlassInput, props)
    await frames()
    expect(input().value).toBe('start')
    expect(out()).toBe(true)
    await userEvent.fill(input(), 'typed')
    expect(props.value).toBe('typed')
    props.value = 'set'
    await frames()
    expect(input().value).toBe('set')
    await userEvent.click(clear())
    expect(props.value).toBe('')
    expect(input().value).toBe('')
    expect(document.activeElement).toBe(input())
    expect(out()).toBe(false)
  })

  it('has the caret after the text it starts with, once it is focused', async () => {
    render(GlassInput, { tier: 'css', id: 'own', defaultValue: 'mine' })
    render(GlassInput, reactive({ tier: 'css' as const, id: 'kept', value: 'yours' }))
    await frames()
    const carets = ['own', 'kept'].map((id) => {
      const node = must(document.querySelector<HTMLInputElement>(`#${id}`))
      node.focus()
      return node.selectionStart
    })
    expect(carets).toEqual([4, 5])
  })

  it('bound to a function that refuses, other text does not stay', async () => {
    const asked = vi.fn<(value: string | number | undefined) => void>()
    render(GlassInput, {
      tier: 'css',
      get value() {
        return 'kept'
      },
      set value(next: string | number | undefined) {
        asked(next)
      },
    })
    await frames()
    await userEvent.fill(input(), 'other')
    expect(asked).toHaveBeenLastCalledWith('other')
    await frames()
    expect(input().value).toBe('kept')
  })

  it('a number is left as it is typed while it means the same to its owner', async () => {
    const props = reactive<{ tier: 'css'; type: 'number'; step: 'any'; value: number | string }>({
      tier: 'css',
      type: 'number',
      step: 'any',
      value: 1,
    })
    render(GlassInput, props)
    await frames()
    await userEvent.fill(input(), '1.50')
    props.value = Number(props.value)
    await frames()
    expect(props.value).toBe(1.5)
    expect(input().value).toBe('1.50')
  })

  it('uncontrolled: starts at defaultValue, submits with the form, and a reset puts it back', async () => {
    const page = render(Inside, {
      tag: 'form',
      component: GlassInput,
      props: { tier: 'css', name: 'who', defaultValue: 'hello' },
    })
    await frames()
    const form = must(page.querySelector('form'))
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
    const props = reactive({ tier: 'css' as const, clearLabel: 'Effacer', clearable: true, defaultValue: 'abc' })
    render(GlassInput, props)
    await frames()
    expect(clear().getAttribute('aria-label')).toBe('Effacer')
    props.clearable = false
    await frames()
    expect(field().querySelector('[data-glass-clear]')).toBeNull()
    props.clearable = true
    await frames()
    await userEvent.click(clear())
    expect(input().value).toBe('')
  })

  it('draws itself from a backdrop bound beside it, and takes the glass off when it unmounts', async () => {
    render(OverField, {})
    await expect.poll(() => field().dataset['glassTier']).toBe('webgl2')
    const element = field()
    expect(element.querySelectorAll('canvas').length).toBe(1)
    await cleanup()
    expect(element.querySelector('canvas')).toBeNull()
    expect(element.dataset['glassTier']).toBeUndefined()
  })

  it('keeps its glass through a new object with the same optics, and makes it again for other optics', async () => {
    const props = reactive<{ backdrop: HTMLCanvasElement; optics: { saturation: number } }>({
      backdrop: scene(),
      optics: { saturation: 1 },
    })
    render(GlassInput, props)
    await expect.poll(() => field().dataset['glassTier']).toBe('webgl2')
    const canvas = field().querySelector('canvas')
    props.optics = { saturation: 1 }
    await frames(2)
    expect(field().querySelector('canvas')).toBe(canvas)
    props.optics = { saturation: 1.2 }
    await expect.poll(() => field().querySelector('canvas') !== canvas).toBe(true)
  })
})

describe('GlassInputError', () => {
  it('shows a pill on a failed submit, describes the input, tells the owner, and goes with the component', async () => {
    const told = vi.fn<(shown: boolean) => void>()
    const page = render(Field, {
      input: { tier: 'css', required: true, 'aria-label': 'Email', name: 'email' },
      error: { match: 'valueMissing', hideAfter: 0, onShownChange: told },
    })
    await frames()
    expect(pills()).toHaveLength(0)
    must(page.querySelector('form')).requestSubmit()
    expect(pills().map((pill) => pill.textContent)).toEqual(['Enter your email.'])
    expect(input().getAttribute('aria-describedby')).not.toBeNull()
    expect(told).toHaveBeenLastCalledWith(true)
    await userEvent.fill(input(), 'a@b.c')
    expect(told).toHaveBeenLastCalledWith(false)
    await userEvent.fill(input(), '')
    must(page.querySelector('form')).requestSubmit()
    await cleanup()
    expect(pills()).toHaveLength(0)
  })
})
