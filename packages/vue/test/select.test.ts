import { h, shallowRef } from 'vue'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassSelect } from '../src/index.ts'
import { backdrop, cleanup, frames, mount, must, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
afterEach(cleanup)

const get = (selector: string): HTMLElement => must(document.querySelector<HTMLElement>(selector))
const trigger = (): HTMLElement => get('[data-glass-select-trigger]')
const native = (): HTMLSelectElement => must(document.querySelector('select'))
const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-glass-select-option]')]
const row = (text: string): HTMLElement => must(rows().find((option) => option.textContent === text))
const press = async (element: HTMLElement): Promise<void> => {
  element.click()
  await frames(2)
}
const shows = (): [string, string] => [trigger().textContent, native().value]

const options = [
  { value: 'admin', label: 'Admin' },
  { value: 'editor', label: 'Editor' },
  { value: 'viewer', label: 'Viewer', disabled: true },
  { label: 'Guests', options: [{ value: 'guest', label: 'Guest' }] },
]
const cities = [
  { value: 'ankara', label: 'Ankara', group: 'Türkiye' },
  { value: 'berlin', label: 'Berlin', group: 'Germany' },
  { value: 'izmir', label: 'İzmir', group: 'Türkiye' },
]
/** Types in the search field, as one change of its text. */
const search = (text: string): void => {
  const field = get('[data-glass-select-search] input')
  if (!(field instanceof HTMLInputElement)) throw new TypeError('no search field')
  field.value = text
  field.dispatchEvent(new InputEvent('input', { bubbles: true }))
}
const select = (props: Record<string, unknown> = {}) =>
  h(GlassSelect, { label: 'Role', options, tier: 'css', ...props })

describe('GlassSelect', () => {
  it('shows the placeholder, then the value chosen from the list', async () => {
    const told = vi.fn<(value: string) => void>()
    const opened = vi.fn<(open: boolean) => void>()
    await mount(() => select({ placeholder: 'Pick a role', onValueChange: told, onOpenChange: opened }))
    expect(shows()).toEqual(['Pick a role', ''])
    await press(trigger())
    expect(rows().map((option) => option.textContent)).toEqual(['Admin', 'Editor', 'Viewer', 'Guest'])
    await press(row('Editor'))
    expect(shows()).toEqual(['Editor', 'editor'])
    expect(told.mock.calls).toEqual([['editor']])
    expect(opened.mock.calls).toEqual([[true], [false]])
  })

  it('starts on defaultValue, and keeps what was chosen when it renders again', async () => {
    const label = shallowRef('Role')
    await mount(() => select({ defaultValue: 'guest', label: label.value }))
    expect(shows()).toEqual(['Guest', 'guest'])
    await press(trigger())
    expect(document.activeElement).toBe(row('Guest'))
    await press(row('Admin'))
    label.value = 'Their role'
    await frames(2)
    expect(get('label').textContent).toBe('Their role')
    expect(shows()).toEqual(['Admin', 'admin'])
  })

  it('only asks when its owner keeps the value, and follows the value its owner sets', async () => {
    const value = shallowRef('admin')
    const asked = vi.fn<(value: string) => void>()
    await mount(() => select({ value: value.value, onValueChange: asked }))
    await press(trigger())
    await press(row('Editor'))
    expect(asked.mock.calls).toEqual([['editor']])
    expect(shows()).toEqual(['Admin', 'admin'])
    value.value = 'guest'
    await frames(2)
    expect(shows()).toEqual(['Guest', 'guest'])
  })

  it('takes v-model:value', async () => {
    const value = shallowRef('admin')
    const answer = (next: string): void => {
      value.value = next
    }
    await mount(() => select({ value: value.value, 'onUpdate:value': answer }))
    await press(trigger())
    await press(row('Editor'))
    expect(value.value).toBe('editor')
    expect(shows()).toEqual(['Editor', 'editor'])
  })

  it('gathers options under their group, in the native select too, and narrows them as you type', async () => {
    const status = shallowRef<((results: number) => string) | undefined>()
    await mount(() => select({ options: cities, search: 'Search cities', empty: 'No city', status: status.value }))
    expect([...native().querySelectorAll('optgroup')].map((group) => [group.label, group.children.length])).toEqual([
      ['Türkiye', 2],
      ['Germany', 1],
    ])
    await press(trigger())
    const field = get('[data-glass-select-search] input')
    expect(field.getAttribute('aria-label')).toBe('Search cities')
    search('tur')
    expect(rows().map((option) => option.textContent)).toEqual(['Ankara', 'İzmir'])
    search('zz')
    expect([get('[data-glass-select-empty]').textContent, get('[role="status"]').textContent]).toEqual([
      'No city',
      'No city',
    ])
    status.value = (results) => `${results} gevonden`
    await frames(2)
    search('ber')
    expect(get('[role="status"]').textContent).toBe('1 gevonden')
    expect(get('[data-glass-select-search] input')).toBe(field)
    await press(row('Berlin'))
    expect(shows()).toEqual(['Berlin', 'berlin'])
  })

  it('lists the options it is given later', async () => {
    const given = shallowRef(options.slice(0, 1))
    await mount(() => select({ options: given.value, value: 'guest' }))
    given.value = options
    await frames(2)
    expect(shows()).toEqual(['Guest', 'guest'])
    await press(trigger())
    expect(rows()).toHaveLength(4)
  })

  it('submits under its name, takes the label slot, and is off while disabled', async () => {
    const disabled = shallowRef(false)
    await mount(() =>
      h(
        'form',
        h(
          GlassSelect,
          { options, tier: 'css', name: 'role', defaultValue: 'admin', disabled: disabled.value },
          {
            label: () => h('b', 'Role'),
          },
        ),
      ),
    )
    expect(get('label b').textContent).toBe('Role')
    expect(new FormData(must(document.querySelector('form'))).get('role')).toBe('admin')
    disabled.value = true
    await frames(2)
    await press(trigger())
    expect(trigger().matches(':disabled')).toBe(true)
    expect(get('[data-glass-popup]').matches(':popover-open')).toBe(false)
  })

  it('stays open when its look changes while its list is open, and tells its owner nothing', async () => {
    const tint = shallowRef(0.5)
    const opened = vi.fn<(open: boolean) => void>()
    await mount(() => select({ tint: tint.value, defaultValue: 'editor', onOpenChange: opened }))
    await press(trigger())
    tint.value = 0.7
    await frames(3)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(row('Editor'))
    expect(opened.mock.calls).toEqual([[true]])
  })

  it('draws its button from a backdrop on the webgl2 tier', async () => {
    const page = backdrop()
    await mount(() => select({ tier: 'webgl2', backdrop: page }))
    await expect.poll(() => trigger().dataset['glassTier']).toBe('webgl2')
  })

  it('takes its button and list away when it is unmounted', async () => {
    await mount(() => select())
    const button = trigger()
    expect(button.parentNode).not.toBeNull()
    unmount()
    // (Out of what held it too, which has left the page with it.)
    expect(button.parentNode).toBeNull()
    expect(document.querySelector('[data-glass-select-trigger], [data-glass-popup]')).toBeNull()
  })
})
