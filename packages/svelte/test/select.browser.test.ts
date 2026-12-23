import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { createRawSnippet } from 'svelte'

import { GlassSelect, type GlassSelectProps } from '../src/index.ts'
import { cleanup, frames, must, render, scene, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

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
const base: GlassSelectProps = { label: 'Role', options, tier: 'css' }
const show = async (props: Partial<GlassSelectProps> = {}): Promise<HTMLElement> => {
  const page = render(GlassSelect, { ...base, ...props })
  await frames(2)
  return page
}
/** One whose props change after it mounted. */
const changing = async (props: Partial<GlassSelectProps>): Promise<GlassSelectProps> => {
  const all = reactive<GlassSelectProps>({ ...base, ...props })
  render(GlassSelect, all)
  await frames(2)
  return all
}

describe('GlassSelect', () => {
  it('shows the placeholder, then the value chosen from the list', async () => {
    const told = vi.fn<(value: string) => void>()
    const opened = vi.fn<(open: boolean) => void>()
    await show({ placeholder: 'Pick a role', onValueChange: told, onOpenChange: opened })
    expect(shows()).toEqual(['Pick a role', ''])
    await press(trigger())
    expect(rows().map((option) => option.textContent)).toEqual(['Admin', 'Editor', 'Viewer', 'Guest'])
    await press(row('Editor'))
    expect(shows()).toEqual(['Editor', 'editor'])
    expect(told.mock.calls).toEqual([['editor']])
    expect(opened.mock.calls).toEqual([[true], [false]])
  })

  it('starts on defaultValue, and keeps what was chosen when another prop changes', async () => {
    const props = await changing({ defaultValue: 'guest' })
    expect(shows()).toEqual(['Guest', 'guest'])
    await press(trigger())
    expect(document.activeElement).toBe(row('Guest'))
    await press(row('Admin'))
    props.label = 'Their role'
    props.placeholder = 'Pick'
    await frames(2)
    expect(get('label').textContent).toBe('Their role')
    expect(shows()).toEqual(['Admin', 'admin'])
  })

  it('bound to a function that refuses, it shows what its owner says', async () => {
    const asked: (string | undefined)[] = []
    render(GlassSelect, {
      ...base,
      get value() {
        return 'admin'
      },
      set value(next: string | undefined) {
        asked.push(next)
      },
    })
    await frames(2)
    await press(trigger())
    await press(row('Editor'))
    expect(asked).toEqual(['editor'])
    expect(shows()).toEqual(['Admin', 'admin'])
  })

  it('bound, it writes its value and follows it', async () => {
    const props = await changing({ value: 'admin' })
    await press(trigger())
    await press(row('Editor'))
    expect(props.value).toBe('editor')
    props.value = 'guest'
    await frames(2)
    expect(shows()).toEqual(['Guest', 'guest'])
  })

  it('gathers options under their group, in the native select too, and narrows them as you type', async () => {
    const props = await changing({ options: cities, search: 'Search cities', empty: 'No city' })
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
    props.status = (results) => `${results} gevonden`
    await frames(2)
    search('ber')
    expect(get('[role="status"]').textContent).toBe('1 gevonden')
    expect(get('[data-glass-select-search] input')).toBe(field)
    await press(row('Berlin'))
    expect(shows()).toEqual(['Berlin', 'berlin'])
  })

  it('lists the options it is given later', async () => {
    const props = await changing({ options: options.slice(0, 1), value: 'guest' })
    props.options = options
    await frames(2)
    expect(shows()).toEqual(['Guest', 'guest'])
    await press(trigger())
    expect(rows()).toHaveLength(4)
  })

  it('submits under its name, takes its label as a snippet, and is off while disabled', async () => {
    const label = createRawSnippet(() => ({ render: () => '<b>Role</b>' }))
    const props = await changing({ label, name: 'role', defaultValue: 'admin' })
    expect(get('label b').textContent).toBe('Role')
    const form = document.createElement('form')
    get('[data-glass-select]').before(form)
    form.append(get('[data-glass-select]'))
    expect(new FormData(form).get('role')).toBe('admin')
    props.disabled = true
    await frames(2)
    await press(trigger())
    expect(trigger().matches(':disabled')).toBe(true)
    expect(get('[data-glass-popup]').matches(':popover-open')).toBe(false)
  })

  it('stays open when its look changes while its list is open, and tells its owner nothing', async () => {
    const opened = vi.fn<(open: boolean) => void>()
    const props = await changing({ tint: 0.5, defaultValue: 'editor', onOpenChange: opened })
    await press(trigger())
    props.tint = 0.7
    await frames(3)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(row('Editor'))
    expect(opened.mock.calls).toEqual([[true]])
  })

  it('draws its button from a backdrop on the webgl2 tier', async () => {
    await show({ tier: 'webgl2', backdrop: scene() })
    await expect.poll(() => trigger().dataset['glassTier'], { timeout: 15_000 }).toBe('webgl2')
  }, 20_000)

  it('takes its button and list away when it is unmounted', async () => {
    await show()
    const button = trigger()
    expect(button.parentNode).not.toBeNull()
    await cleanup()
    // (Out of what held it too, which has left the page with it.)
    expect(button.parentNode).toBeNull()
    expect(document.querySelector('[data-glass-select-trigger], [data-glass-popup]')).toBeNull()
  })
})
