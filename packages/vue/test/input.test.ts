import { h, ref } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassInput, GlassInputError } from '../src/index.ts'
import { backdrop, cleanup, frames, mount, must, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
beforeEach(() => {
  document.body.style.padding = '100px'
})
/** The mouse is left in the page's corner: the files after this one draw glass where a click here left it. */
afterEach(async () => {
  cleanup()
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
  it('gives its class to the field, the rest to the input, which a ref to the component has', async () => {
    const held = ref<{ input: HTMLInputElement | null } | null>(null)
    await mount(() =>
      h(GlassInput, { tier: 'css', class: 'mine', inputClass: 'text', type: 'email', required: true, ref: held }),
    )
    expect(field().className).toBe('mine')
    expect(input().className).toBe('text')
    expect(input().type).toBe('email')
    expect(input().required).toBe(true)
    expect(held.value?.input).toBe(input())
  })

  it('shows its start and end slots, and pressing them focuses the text', async () => {
    await mount(() =>
      h(GlassInput, { tier: 'css' }, { start: () => h('i', { id: 'a' }, '@'), end: () => h('b', { id: 'b' }, '.com') }),
    )
    expect(field().querySelector('[data-glass-start] #a')).not.toBeNull()
    await userEvent.click(must(field().querySelector('[data-glass-end] #b')))
    expect(document.activeElement).toBe(input())
  })

  it('controlled (v-model:value): typing and the clear button tell the owner, and what the owner sets shows', async () => {
    const value = ref('start')
    await mount(() =>
      h(GlassInput, {
        tier: 'css',
        value: value.value,
        'onUpdate:value': (next: string) => {
          value.value = next
        },
      }),
    )
    expect(input().value).toBe('start')
    expect(out()).toBe(true)
    await userEvent.fill(input(), 'typed')
    expect(value.value).toBe('typed')
    value.value = 'set'
    await frames()
    expect(input().value).toBe('set')
    await userEvent.click(clear())
    expect(value.value).toBe('')
    expect(input().value).toBe('')
    expect(document.activeElement).toBe(input())
    expect(out()).toBe(false)
  })

  it('has the caret after the text it starts with, once it is focused', async () => {
    await mount(() => [
      h(GlassInput, { tier: 'css', id: 'own', defaultValue: 'mine' }),
      h(GlassInput, { tier: 'css', id: 'kept', value: 'yours' }),
    ])
    const carets = ['own', 'kept'].map((id) => {
      const node = must(document.querySelector<HTMLInputElement>(`#${id}`))
      node.focus()
      return node.selectionStart
    })
    expect(carets).toEqual([4, 5])
  })

  it('controlled: text its owner refuses does not stay', async () => {
    const asked = vi.fn<(value: string) => void>()
    await mount(() => h(GlassInput, { tier: 'css', value: 'kept', onValueChange: asked }))
    await userEvent.fill(input(), 'other')
    expect(asked).toHaveBeenLastCalledWith('other')
    await frames()
    expect(input().value).toBe('kept')
  })

  it('controlled: a number is left as it is typed while it means the same', async () => {
    const value = ref<number | string>(1)
    await mount(() =>
      h(GlassInput, {
        tier: 'css',
        type: 'number',
        step: 'any',
        value: value.value,
        onValueChange: (next: string) => {
          value.value = Number(next)
        },
      }),
    )
    await userEvent.fill(input(), '1.50')
    await frames()
    expect(value.value).toBe(1.5)
    expect(input().value).toBe('1.50')
  })

  it('uncontrolled: starts at defaultValue, submits with the form, and a reset puts it back', async () => {
    const page = await mount(() => h('form', [h(GlassInput, { tier: 'css', name: 'who', defaultValue: 'hello' })]))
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

  it('has the clear button named as told, and none with clearable false', async () => {
    const clearable = ref(true)
    await mount(() => h(GlassInput, { tier: 'css', clearLabel: 'Effacer', clearable: clearable.value }))
    expect(clear().getAttribute('aria-label')).toBe('Effacer')
    clearable.value = false
    await frames()
    expect(field().querySelector('[data-glass-clear]')).toBeNull()
  })

  it('draws itself from a backdrop, given as a ref too, and takes the glass off when it unmounts', async () => {
    const scene = ref<HTMLCanvasElement | null>(null)
    await mount(() => h(GlassInput, { backdrop: scene }))
    expect(field().dataset['glassTier']).toBe('css')
    scene.value = backdrop()
    await expect.poll(() => field().dataset['glassTier']).toBe('webgl2')
    const element = field()
    expect(element.querySelectorAll('canvas').length).toBe(1)
    unmount()
    expect(element.querySelector('canvas')).toBeNull()
    expect(element.dataset['glassTier']).toBeUndefined()
  })
})

describe('GlassInputError', () => {
  it('shows a pill on a failed submit, describes the input, tells the owner, and goes with the component', async () => {
    const shown = vi.fn<(shown: boolean) => void>()
    const page = await mount(() =>
      h('form', [
        h(GlassInput, { tier: 'css', required: true, 'aria-label': 'Email', name: 'email' }),
        h(
          GlassInputError,
          { match: 'valueMissing', hideAfter: 0, onShownChange: shown },
          { default: () => 'Enter your email.' },
        ),
      ]),
    )
    expect(pills()).toHaveLength(0)
    must(page.querySelector('form')).requestSubmit()
    expect(pills().map((pill) => pill.textContent)).toEqual(['Enter your email.'])
    expect(input().getAttribute('aria-describedby')).not.toBeNull()
    expect(shown).toHaveBeenLastCalledWith(true)
    await userEvent.fill(input(), 'a@b.c')
    expect(shown).toHaveBeenLastCalledWith(false)
    await userEvent.fill(input(), '')
    must(page.querySelector('form')).requestSubmit()
    unmount()
    expect(pills()).toHaveLength(0)
  })
})
