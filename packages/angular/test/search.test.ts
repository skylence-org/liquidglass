import { signal } from '@angular/core'
import { GlassSearch, type GlassSearchItem, type GlassSearchLayer } from '@skylence-ai/liquidglass-angular'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { backdrop, frames, loadGlassCss, must, removeBackdrops, render } from './helpers.ts'

beforeAll(loadGlassCss)
/** The mouse is taken off too: a press leaves it where it pressed, and what a later test draws there would come under it. */
afterEach(async () => {
  removeBackdrops()
  const corner = document.createElement('div')
  corner.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;z-index:2147483647'
  document.body.append(corner)
  await userEvent.hover(corner)
  corner.remove()
})

const item = (label: string, more: Partial<GlassSearchItem> = {}): GlassSearchItem => ({ value: label, label, ...more })
const apps = [item('Notes'), item('Mail'), item('Music', { keywords: ['songs'] }), item('Voice Notes')]
const files = [item('notes.txt'), item('report.pdf')]
const people = [item('Nora Ames')]

const all = (selector: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)]
const texts = (selector: string): string[] => all(selector).map((el) => el.textContent.trim())
const input = (): HTMLInputElement => must(document.querySelector<HTMLInputElement>('input[role="combobox"]'))
const field = (): HTMLElement => must(document.querySelector<HTMLElement>('[data-glass-field]'))
const options = (): string[] => texts('[role="option"] [data-glass-label]')
const marked = (): string[] => texts('[role="option"][aria-selected="true"] [data-glass-label]')
const chosen = (): string[] => texts('[data-glass-chosen]')
const apart = (): boolean => 'glassApart' in field().dataset
const press = async (selector: string, at = 0): Promise<void> => {
  await userEvent.click(must(all(selector)[at]))
}

/** What the remote layer answers: foo.txt to "f", and a failure to anything typed after it. */
const answer = (query: string): Promise<GlassSearchItem[]> =>
  query === 'f' ? Promise.resolve([item('foo.txt')]) : Promise.reject(new Error('down'))

const LAYERS = `[
  { value: 'apps', label: 'Apps', icon: a, items: apps },
  { value: 'files', label: 'Files', icon: f, items: files },
  { value: 'people', label: 'People', icon: p, items: people },
]`
/** A search in the three layers (or `layers`), with these inputs too. */
const search = (inputs = '', fields: Record<string, unknown> = {}, layers = LAYERS): ReturnType<typeof render> =>
  render(
    `<ng-template #a><i>apps</i></ng-template><ng-template #f><i>files</i></ng-template>
      <ng-template #p><i>people</i></ng-template><ng-template #nothing><b>Nothing here</b></ng-template>
      <div lgGlassSearch ${inputs.includes('tier=') ? '' : 'tier="css"'} label="Search" [layers]="${layers}" ${inputs}></div>`,
    [GlassSearch],
    { apps, files, people, ...fields },
  )

describe('GlassSearch', () => {
  it('ranks what its layers have, completes the text, and the arrow keys move and wrap', async () => {
    const fixture = await search()
    await userEvent.type(input(), 'not')
    await fixture.whenStable()
    expect(options()).toEqual(['Notes', 'notes.txt', 'Voice Notes'])
    expect(input().getAttribute('aria-expanded')).toBe('true')
    expect(texts('[data-glass-rest]')).toEqual(['es'])
    expect(marked()).toEqual(['Notes'])
    await userEvent.keyboard('{ArrowDown}')
    await fixture.whenStable()
    expect(marked()).toEqual(['notes.txt'])
    expect(input().getAttribute('aria-activedescendant')).toBe(must(all('[aria-selected="true"]')[0]).id)
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    await fixture.whenStable()
    expect(marked()).toEqual(['Voice Notes'])
    await userEvent.keyboard('{ArrowDown}{Tab}')
    await fixture.whenStable()
    expect(input().value).toBe('Notes')
    expect(document.activeElement).toBe(input())
  })

  it('runs the action of the marked result on Enter, and empties once it has settled', async () => {
    const settle = { done: (): void => {} }
    const action = vi.fn<(item: GlassSearchItem, layer: GlassSearchLayer) => Promise<void>>(
      () =>
        new Promise((resolve) => {
          settle.done = resolve
        }),
    )
    await search('[action]="action"', { action })
    await userEvent.type(input(), 'mai{Enter}')
    expect(action.mock.calls.map(([found, layer]) => [found.value, layer.value])).toEqual([['Mail', 'apps']])
    expect(input().value).toBe('mai')
    settle.done()
    await expect.poll(() => input().value).toBe('')
  })

  // Safari sends the Enter that ends a composition after it, with `isComposing` false and the key code 229.
  it('leaves the keys of an input method to it: they choose no result and empty no field', async () => {
    const onAction = vi.fn<() => void>()
    await search('[action]="action"', { action: onAction })
    await userEvent.type(input(), 'mai')
    for (const init of [
      { key: 'Enter', keyCode: 229 },
      { key: 'Enter', isComposing: true },
      { key: 'Escape', isComposing: true },
    ])
      input().dispatchEvent(new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true }))
    expect(onAction).not.toHaveBeenCalled()
    expect(input().value).toBe('mai')
  })

  it('looks in one layer when its chip is pressed, and lets it go on Backspace in the empty field', async () => {
    const layerChange = vi.fn<(layer: string | null) => void>()
    const fixture = await search('(layerChange)="layerChange($event)"', { layerChange })
    await userEvent.type(input(), 'not')
    await fixture.whenStable()
    expect(texts('[data-glass-pick]')).toEqual(['appsApps', 'filesFiles'])
    await press('[data-glass-pick]', 1)
    await fixture.whenStable()
    expect(layerChange).toHaveBeenLastCalledWith('files')
    expect(chosen()).toEqual(['filesFiles'])
    expect(options()).toEqual(['notes.txt'])
    expect(document.activeElement).toBe(input())
    await userEvent.keyboard('{Escape}')
    await fixture.whenStable()
    expect(options()).toEqual(['notes.txt', 'report.pdf'])
    await userEvent.keyboard('{Backspace}')
    await fixture.whenStable()
    expect(chosen()).toEqual([])
  })

  it('takes its text and its layer from its owner, and tells what they would become', async () => {
    const queryChange = vi.fn<(query: string) => void>()
    const layerChange = vi.fn<(layer: string | null) => void>()
    const fixture = await search(
      'query="ab" layer="files" (queryChange)="queryChange($event)" (layerChange)="layerChange($event)"',
      { queryChange, layerChange },
    )
    await userEvent.type(input(), 'c')
    await fixture.whenStable()
    expect(queryChange).toHaveBeenLastCalledWith('abc')
    expect(input().value).toBe('ab')
    await press('[data-glass-chosen]')
    await fixture.whenStable()
    expect(layerChange).toHaveBeenLastCalledWith(null)
    expect(chosen()).toEqual(['filesFiles'])
  })

  it('controlled: follows its owner, who keeps it with [(query)]', async () => {
    const query = signal('')
    const fixture = await search('[(query)]="query"', { query })
    await userEvent.type(input(), 'mai')
    await fixture.whenStable()
    expect(query()).toBe('mai')
    expect(options()).toEqual(['Mail'])
    query.set('rep')
    await fixture.whenStable()
    expect(options()).toEqual(['report.pdf'])
    expect(input().value).toBe('rep')
  })

  it('lists what a layer answers later, and nothing of a search that failed', async () => {
    await search(
      '',
      { answer },
      "[{ value: 'remote', label: 'Remote', icon: p, search: answer }, { value: 'apps', label: 'Apps', icon: a, items: apps }]",
    )
    await userEvent.type(input(), 'f')
    await expect.poll(options).toContain('foo.txt')
    await userEvent.type(input(), 'z')
    await expect.poll(options).toEqual([])
    await expect.poll(() => texts('[data-glass-empty]')).toEqual(['No results'])
  })

  it('says how many results there are, one in the singular', async () => {
    const fixture = await search()
    await userEvent.type(input(), 'mai')
    await fixture.whenStable()
    expect(texts('[role=status]')).toEqual(['1 result'])
    await userEvent.type(input(), 'zz')
    await fixture.whenStable()
    expect(texts('[role=status]')).toEqual(['No results'])
  })

  it('says how many results there are in your words', async () => {
    const fixture = await search('[status]="said"', { said: (n: number) => `${n} gevonden` })
    await userEvent.type(input(), 'mai')
    await fixture.whenStable()
    expect(texts('[role=status]')).toEqual(['1 gevonden'])
  })

  it('never shows a search still out as one that found nothing', async () => {
    const asked: ((items: GlassSearchItem[]) => void)[] = []
    const later = (): Promise<GlassSearchItem[]> =>
      new Promise((resolve) => {
        asked.push(resolve)
      })
    const fixture = await search('', { later }, "[{ value: 'remote', label: 'Remote', icon: p, search: later }]")
    const states: (string | undefined)[] = []
    const watch = new MutationObserver((records) => {
      states.push(...records.map(() => field().dataset['state']))
    })
    watch.observe(field(), { attributes: true, attributeFilter: ['data-state'] })
    await userEvent.type(input(), 'f')
    await expect.poll(() => asked.length).toBe(1)
    await fixture.whenStable()
    await frames(2)
    expect(states).toEqual([])
    expect(input().getAttribute('aria-busy')).toBe('true')
    must(asked[0])([item('foo.txt')])
    await expect.poll(options).toEqual(['foo.txt'])
    watch.disconnect()
  })

  it('keeps the element of a row that stays listed as the text goes on', async () => {
    const fixture = await search()
    await userEvent.type(input(), 'no')
    await fixture.whenStable()
    const row = must(all('[role="option"]')[0])
    await userEvent.type(input(), 't')
    await fixture.whenStable()
    expect(all('[role="option"]')[0]).toBe(row)
    expect(marked()).toEqual(['Notes'])
  })

  it('draws a result its own icon, else its layer’s, and the empty message it is given', async () => {
    const fixture = await search(
      '[empty]="nothing"',
      {},
      "[{ value: 'apps', label: 'Apps', icon: a, items: [{ value: 'Mail', label: 'Mail', icon: p }, { value: 'Music', label: 'Music' }] }, { value: 'files', label: 'Files', icon: f, items: files }]",
    )
    expect(texts('[data-glass-drop] i')).toEqual(['apps', 'files'])
    await userEvent.type(input(), 'm')
    await fixture.whenStable()
    expect(texts('[role="option"] i')).toEqual(['people', 'apps'])
    await userEvent.type(input(), 'zz')
    await fixture.whenStable()
    expect(texts('[data-glass-empty] b')).toEqual(['Nothing here'])
  })

  it('lets its layers out under focus once it has been waited on, and takes them back in when typed in', async () => {
    const after = signal(600_000)
    const fixture = await search('[layersAfter]="after()"', { after })
    input().focus()
    await frames(3)
    expect(apart()).toBe(false)
    after.set(30)
    await expect.poll(apart).toBe(true)
    await userEvent.type(input(), 'n')
    await fixture.whenStable()
    expect(apart()).toBe(false)
  })

  it('looks in a layer when its droplet is pressed, and is off when disabled', async () => {
    const disabled = signal(false)
    const fixture = await search('layersAfter="30" [disabled]="disabled()"', { disabled })
    input().focus()
    await expect.poll(apart).toBe(true)
    await press('[data-glass-drop]', 1)
    await fixture.whenStable()
    expect(chosen()).toEqual(['filesFiles'])
    disabled.set(true)
    await fixture.whenStable()
    expect(input().disabled).toBe(true)
  })

  it('draws from a backdrop on the webgl2 tier, grows into its results, and takes its glass off', async () => {
    const fixture = await search('tier="webgl2" [backdrop]="picture"', { picture: backdrop() })
    await expect.poll(() => field().dataset['glassTier'], { timeout: 15000 }).toBe('webgl2')
    await userEvent.type(input(), 'not')
    await expect.poll(() => field().offsetHeight, { timeout: 15000 }).toBeGreaterThan(120)
    const glass = field()
    fixture.destroy()
    expect(glass.querySelector('canvas')).toBeNull()
    expect(glass.dataset['glassTier']).toBeUndefined()
  }, 40000)
})
