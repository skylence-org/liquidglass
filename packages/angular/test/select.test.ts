import { signal } from '@angular/core'
import { FormControl, ReactiveFormsModule } from '@angular/forms'
import { GlassSelect, type GlassSelectGroup, type GlassSelectOption } from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'

import { backdrop, frames, loadGlassCss, must, removeBackdrops, render } from './helpers.ts'

beforeAll(loadGlassCss)
afterEach(removeBackdrops)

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

const all = (): (GlassSelectOption | GlassSelectGroup)[] => [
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
const role = (inputs = '', fields: Record<string, unknown> = {}): ReturnType<typeof render> =>
  render(
    `<ng-template #bold><b>Role</b></ng-template>
      <form><div lgGlassSelect tier="css" [label]="${inputs.includes('bold') ? 'bold' : "'Role'"}" [options]="options()" ${inputs.replace('bold', '')}></div></form>`,
    [GlassSelect, ReactiveFormsModule],
    { options: signal(all()), ...fields },
  )

describe('GlassSelect', () => {
  it('shows the placeholder, then the value chosen from the list', async () => {
    const told = vi.fn<(value: string) => void>()
    const opened = vi.fn<(open: boolean) => void>()
    await role('placeholder="Pick a role" (valueChange)="told($event)" (openChange)="opened($event)"', { told, opened })
    expect(shows()).toEqual(['Pick a role', ''])
    await press(trigger())
    expect(rows().map((option) => option.textContent)).toEqual(['Admin', 'Editor', 'Viewer', 'Guest'])
    await press(row('Editor'))
    expect(shows()).toEqual(['Editor', 'editor'])
    expect(told.mock.calls).toEqual([['editor']])
    expect(opened.mock.calls).toEqual([[true], [false]])
  })

  it('starts on defaultValue, and keeps what was chosen when its options are written anew', async () => {
    const options = signal(all())
    const fixture = await role('defaultValue="guest"', { options })
    expect(shows()).toEqual(['Guest', 'guest'])
    await press(trigger())
    expect(document.activeElement).toBe(row('Guest'))
    await press(row('Admin'))
    options.set([...all(), { value: 'owner', label: 'Owner' }])
    await fixture.whenStable()
    await frames(2)
    expect(native().options).toHaveLength(6)
    expect(shows()).toEqual(['Admin', 'admin'])
  })

  it('only asks when its owner keeps the value, and follows the value its owner sets', async () => {
    const value = signal('admin')
    const asked = vi.fn<(value: string) => void>()
    const fixture = await role('[value]="value()" (valueChange)="asked($event)"', { value, asked })
    await press(trigger())
    await press(row('Editor'))
    expect(asked.mock.calls).toEqual([['editor']])
    expect(shows()).toEqual(['Admin', 'admin'])
    value.set('guest')
    await fixture.whenStable()
    expect(shows()).toEqual(['Guest', 'guest'])
  })

  it('controlled: follows its owner, who keeps it with [(value)]', async () => {
    const value = signal('admin')
    await role('[(value)]="value"', { value })
    await press(trigger())
    await press(row('Editor'))
    expect(value()).toBe('editor')
    expect(shows()).toEqual(['Editor', 'editor'])
  })

  it('works with Angular forms: a control writes it, hears it, disables it and learns it was touched', async () => {
    const control = new FormControl('admin')
    const fixture = await role('[formControl]="control"', { control })
    expect(shows()).toEqual(['Admin', 'admin'])
    await press(trigger())
    await press(row('Editor'))
    expect(control.value).toBe('editor')
    control.setValue(null)
    await fixture.whenStable()
    expect(native().value).toBe('')
    trigger().focus()
    trigger().blur()
    expect(control.touched).toBe(true)
    control.disable()
    await fixture.whenStable()
    await frames(2)
    expect(trigger().matches(':disabled')).toBe(true)
  })

  it('gathers options under their group, in the native select too, and narrows them as you type', async () => {
    const status = signal<((results: number) => string) | null>(null)
    const fixture = await role('search="Search cities" empty="No city" [status]="status() ?? undefined"', {
      options: signal(cities),
      status,
    })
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
    status.set((results) => `${results} gevonden`)
    await fixture.whenStable()
    search('ber')
    expect(get('[role="status"]').textContent).toBe('1 gevonden')
    expect(get('[data-glass-select-search] input')).toBe(field)
    await press(row('Berlin'))
    expect(shows()).toEqual(['Berlin', 'berlin'])
  })

  it('lists the options it is given later', async () => {
    const options = signal(all().slice(0, 1))
    const fixture = await role('value="guest"', { options })
    options.set(all())
    await fixture.whenStable()
    expect(shows()).toEqual(['Guest', 'guest'])
    await press(trigger())
    expect(rows()).toHaveLength(4)
  })

  it('submits under its name, takes a template as its label, and is off while disabled', async () => {
    const disabled = signal(false)
    const fixture = await role('bold name="role" defaultValue="admin" [disabled]="disabled()"', { disabled })
    expect(get('label b').textContent).toBe('Role')
    expect(new FormData(must(document.querySelector('form'))).get('role')).toBe('admin')
    disabled.set(true)
    await fixture.whenStable()
    await frames(2)
    await press(trigger())
    expect(trigger().matches(':disabled')).toBe(true)
    expect(get('[data-glass-popup]').matches(':popover-open')).toBe(false)
  })

  it('stays open when its look changes while its list is open, and tells its owner nothing', async () => {
    const tint = signal(0.5)
    const opened = vi.fn<(open: boolean) => void>()
    const fixture = await role('[tint]="tint()" defaultValue="editor" (openChange)="opened($event)"', { tint, opened })
    await press(trigger())
    tint.set(0.7)
    await fixture.whenStable()
    await frames(3)
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(row('Editor'))
    expect(opened.mock.calls).toEqual([[true]])
  })

  it('draws its button from a backdrop on the webgl2 tier', async () => {
    await role('[tier]="tier" [backdrop]="picture"', { tier: 'webgl2', picture: backdrop() })
    await expect.poll(() => trigger().dataset['glassTier']).toBe('webgl2')
  })

  it('takes its button and list away when it is destroyed', async () => {
    const fixture = await role()
    fixture.destroy()
    expect(document.querySelector('[data-glass-select-trigger], [data-glass-popup]')).toBeNull()
  })
})
