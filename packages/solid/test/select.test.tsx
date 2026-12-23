import { createSignal, type JSX } from 'solid-js'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { GlassSelect, type GlassSelectProps } from '../src/index.ts'
import { cleanup, frames, loadGlassCss, mount, must, scene, unmount } from './helpers.ts'

beforeAll(async () => {
  await loadGlassCss()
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

const all = (): GlassSelectProps['options'] => [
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
const Role = (props: Partial<GlassSelectProps>): JSX.Element => (
  <GlassSelect label="Role" options={all()} tier="css" {...props} />
)

describe('GlassSelect', () => {
  it('shows the placeholder, then the value chosen from the list', async () => {
    const told = vi.fn<(value: string) => void>()
    const opened = vi.fn<(open: boolean) => void>()
    await mount(() => <Role placeholder="Pick a role" onValueChange={told} onOpenChange={opened} />)
    expect(shows()).toEqual(['Pick a role', ''])
    await press(trigger())
    expect(rows().map((option) => option.textContent)).toEqual(['Admin', 'Editor', 'Viewer', 'Guest'])
    await press(row('Editor'))
    expect(shows()).toEqual(['Editor', 'editor'])
    expect(told.mock.calls).toEqual([['editor']])
    expect(opened.mock.calls).toEqual([[true], [false]])
  })

  it('starts on defaultValue, and keeps what was chosen when its options are written anew', async () => {
    const [options, setOptions] = createSignal(all())
    await mount(() => <Role defaultValue="guest" options={options()} />)
    expect(shows()).toEqual(['Guest', 'guest'])
    await press(trigger())
    expect(document.activeElement).toBe(row('Guest'))
    await press(row('Admin'))
    setOptions([...all(), { value: 'owner', label: 'Owner' }])
    await frames(2)
    expect(native().options).toHaveLength(6)
    expect(shows()).toEqual(['Admin', 'admin'])
  })

  it('only asks when its owner keeps the value, and follows the value its owner sets', async () => {
    const [value, setValue] = createSignal('admin')
    const asked = vi.fn<(value: string) => void>()
    await mount(() => <Role value={value()} onValueChange={asked} />)
    await press(trigger())
    await press(row('Editor'))
    expect(asked.mock.calls).toEqual([['editor']])
    expect(shows()).toEqual(['Admin', 'admin'])
    setValue('guest')
    expect(shows()).toEqual(['Guest', 'guest'])
  })

  it('controlled: follows its owner', async () => {
    const [value, setValue] = createSignal('admin')
    await mount(() => <Role value={value()} onValueChange={(next) => void setValue(next)} />)
    await press(trigger())
    await press(row('Editor'))
    expect(value()).toBe('editor')
    expect(shows()).toEqual(['Editor', 'editor'])
  })

  it('gathers options under their group, in the native select too, and narrows them as you type', async () => {
    const [status, setStatus] = createSignal<GlassSelectProps['status']>()
    await mount(() => <Role options={cities} search="Search cities" empty="No city" status={status()} />)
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
    setStatus(() => (results: number) => `${results} gevonden`)
    search('ber')
    expect(get('[role="status"]').textContent).toBe('1 gevonden')
    expect(get('[data-glass-select-search] input')).toBe(field)
    await press(row('Berlin'))
    expect(shows()).toEqual(['Berlin', 'berlin'])
  })

  it('lists the options it is given later', async () => {
    const [options, setOptions] = createSignal<GlassSelectProps['options']>(all().slice(0, 1))
    await mount(() => <Role options={options()} value="guest" />)
    setOptions(all())
    expect(shows()).toEqual(['Guest', 'guest'])
    await press(trigger())
    expect(rows()).toHaveLength(4)
  })

  it('submits under its name, takes an element as its label, and is off while disabled', async () => {
    const [disabled, setDisabled] = createSignal(false)
    await mount(() => (
      <form>
        <Role name="role" defaultValue="admin" label={<b>Role</b>} disabled={disabled()} />
      </form>
    ))
    expect(get('label b').textContent).toBe('Role')
    expect(new FormData(must(document.querySelector('form'))).get('role')).toBe('admin')
    setDisabled(true)
    await frames(2)
    await press(trigger())
    expect(trigger().matches(':disabled')).toBe(true)
    expect(get('[data-glass-popup]').matches(':popover-open')).toBe(false)
  })

  it('stays open when its look changes while its list is open, and tells its owner nothing', async () => {
    const [tint, setTint] = createSignal(0.5)
    const opened = vi.fn<(open: boolean) => void>()
    await mount(() => <Role tint={tint()} defaultValue="editor" onOpenChange={opened} />)
    await press(trigger())
    setTint(0.7)
    await frames(3)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(row('Editor'))
    expect(opened.mock.calls).toEqual([[true]])
  })

  it('draws its button from a backdrop on the webgl2 tier', async () => {
    const picture = scene('#3b82f6', 400, 400)
    await mount(() => <Role tier="webgl2" backdrop={() => picture} />)
    await expect.poll(() => trigger().dataset['glassTier']).toBe('webgl2')
  })

  it('takes its button and list away when it is unmounted', async () => {
    await mount(() => <Role />)
    const button = trigger()
    expect(button.parentNode).not.toBeNull()
    unmount()
    // (Out of what held it too, which has left the page with it.)
    expect(button.parentNode).toBeNull()
    expect(document.querySelector('[data-glass-select-trigger], [data-glass-popup]')).toBeNull()
  })
})
