import { h, nextTick, shallowRef } from 'vue'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassSearch, type GlassSearchItem, type GlassSearchLayer, type GlassSearchProps } from '../src/index.ts'
import { backdrop, cleanup, frames, mount, must, styled, unmount } from './support.ts'

beforeAll(async () => {
  await styled()
})
/** The mouse is taken off too: a press leaves it where it pressed, and what a later test draws there would come under it. */
afterEach(async () => {
  cleanup()
  const corner = document.createElement('div')
  corner.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;z-index:2147483647'
  document.body.append(corner)
  await userEvent.hover(corner)
  corner.remove()
})

const item = (label: string, more: Partial<GlassSearchItem> = {}): GlassSearchItem => ({ value: label, label, ...more })
const apps: GlassSearchLayer = {
  value: 'apps',
  label: 'Apps',
  items: [item('Notes'), item('Mail'), item('Music', { keywords: ['songs'] }), item('Voice Notes')],
}
const files: GlassSearchLayer = { value: 'files', label: 'Files', items: [item('notes.txt'), item('report.pdf')] }
const people: GlassSearchLayer = { value: 'people', label: 'People', items: [item('Nora Ames')] }
const layers = [apps, files, people]

const all = (selector: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)]
const texts = (selector: string): string[] => all(selector).map((el) => el.textContent)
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

/** The icon slot, saying whose it is. */
const icon = ({ layer, item: found }: { layer: GlassSearchLayer; item?: GlassSearchItem | undefined }) =>
  h('i', found?.value ?? layer.value)

const search = (props: Partial<GlassSearchProps> = {}) =>
  h(GlassSearch, { tier: 'css', layers, label: 'Search', ...props })

describe('GlassSearch', () => {
  it('ranks what its layers have, completes the text, and the arrow keys move and wrap', async () => {
    await mount(() => search())
    await userEvent.type(input(), 'not')
    expect(options()).toEqual(['Notes', 'notes.txt', 'Voice Notes'])
    expect(input().getAttribute('aria-expanded')).toBe('true')
    expect(texts('[data-glass-rest]')).toEqual(['es'])
    // (The layer's name stands after a dash with a space on both sides.)
    const from = must(all('[data-glass-from]')[0])
    expect(getComputedStyle(from, '::before').content).toBe('" \u2014 "')
    expect(marked()).toEqual(['Notes'])
    await userEvent.keyboard('{ArrowDown}')
    expect(marked()).toEqual(['notes.txt'])
    expect(input().getAttribute('aria-activedescendant')).toBe(must(all('[aria-selected="true"]')[0]).id)
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(marked()).toEqual(['Voice Notes'])
    await userEvent.keyboard('{ArrowDown}{Tab}')
    expect(input().value).toBe('Notes')
    expect(document.activeElement).toBe(input())
  })

  it('runs the action of the marked result on Enter, and empties once it has settled', async () => {
    const settle = { done: (): void => {} }
    const onAction = vi.fn<(item: GlassSearchItem, layer: GlassSearchLayer) => Promise<void>>(
      () =>
        new Promise((resolve) => {
          settle.done = resolve
        }),
    )
    await mount(() => search({ onAction }))
    await userEvent.type(input(), 'mai{Enter}')
    expect(onAction.mock.calls.map(([found, layer]) => [found.value, layer.value])).toEqual([['Mail', 'apps']])
    expect(input().value).toBe('mai')
    settle.done()
    await expect.poll(() => input().value).toBe('')
  })

  // Safari sends the Enter that ends a composition after it, with `isComposing` false and the key code 229.
  it('leaves the keys of an input method to it: they choose no result and empty no field', async () => {
    const onAction = vi.fn<() => void>()
    await mount(() => search({ onAction }))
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
    const onLayerChange = vi.fn<(layer: string | null) => void>()
    await mount(() => search({ onLayerChange }))
    await userEvent.type(input(), 'not')
    expect(texts('[data-glass-pick]')).toEqual(['Apps', 'Files'])
    // By key (the first Tab takes what completes the text), its ring lies inside it: the row scrolls, and would cut one outside.
    await userEvent.keyboard('{Tab}{Tab}')
    const chip = must(all('[data-glass-pick]')[0])
    expect(document.activeElement).toBe(chip)
    expect(getComputedStyle(chip).outlineOffset).toBe('-2px')
    await press('[data-glass-pick]', 1)
    expect(onLayerChange).toHaveBeenLastCalledWith('files')
    expect(chosen()).toEqual(['Files'])
    expect(options()).toEqual(['notes.txt'])
    expect(document.activeElement).toBe(input())
    await userEvent.keyboard('{Escape}')
    expect(options()).toEqual(['notes.txt', 'report.pdf'])
    await userEvent.keyboard('{Backspace}')
    expect(chosen()).toEqual([])
  })

  it('takes its text and its layer from its owner, and tells what they would become', async () => {
    const onQueryChange = vi.fn<(query: string) => void>()
    const onLayerChange = vi.fn<(layer: string | null) => void>()
    await mount(() => search({ query: 'ab', layer: 'files', onQueryChange, onLayerChange }))
    await userEvent.type(input(), 'c')
    expect(onQueryChange).toHaveBeenLastCalledWith('abc')
    await expect.poll(() => input().value).toBe('ab')
    await press('[data-glass-chosen]')
    expect(onLayerChange).toHaveBeenLastCalledWith(null)
    expect(chosen()).toEqual(['Files'])
  })

  it('keeps nothing of a change its owner refused, for when the owner lets go of it', async () => {
    const props = shallowRef<Record<string, unknown>>({ query: 'ab', layer: 'files' })
    await mount(() => search(props.value))
    await userEvent.type(input(), 'c')
    await press('[data-glass-chosen]')
    props.value = { layer: 'files' }
    await expect.poll(() => input().value).toBe('')
    await userEvent.type(input(), 'not')
    await expect.poll(options).toEqual(['notes.txt'])
    props.value = {}
    await frames(2)
    expect(chosen()).toEqual([])
    expect(input().value).toBe('not')
  })

  it('takes v-model:query', async () => {
    const query = shallowRef('')
    await mount(() =>
      search({
        query: query.value,
        'onUpdate:query': (next: string) => {
          query.value = next
        },
      }),
    )
    await userEvent.type(input(), 'mai')
    expect(query.value).toBe('mai')
    expect(options()).toEqual(['Mail'])
    query.value = 'rep'
    await expect.poll(options).toEqual(['report.pdf'])
    expect(input().value).toBe('rep')
  })

  it('lists what a layer answers later, and nothing of a search that failed', async () => {
    const remote: GlassSearchLayer = {
      value: 'remote',
      label: 'Remote',
      search: answer,
    }
    await mount(() => search({ layers: [remote, apps] }))
    await userEvent.type(input(), 'f')
    await expect.poll(options).toContain('foo.txt')
    await userEvent.type(input(), 'z')
    await expect.poll(options).toEqual([])
    await expect.poll(() => texts('[data-glass-empty]')).toEqual(['No results'])
  })

  it('says how many results there are, one in the singular, and in your words', async () => {
    const props = shallowRef<Partial<GlassSearchProps>>({})
    await mount(() => search(props.value))
    await userEvent.type(input(), 'ma')
    expect(texts('[role=status]')).toEqual(['1 result'])
    await userEvent.type(input(), 'zz')
    expect(texts('[role=status]')).toEqual(['No results'])
    props.value = { status: (n) => `${n} gevonden` }
    await nextTick()
    expect(texts('[role=status]')).toEqual(['0 gevonden'])
  })

  it('draws the icon slot for a layer and for a result, and the empty slot', async () => {
    await mount(() =>
      h(
        GlassSearch,
        { tier: 'css', layers, label: 'Search' },
        {
          icon,
          empty: () => h('b', 'Nothing here'),
        },
      ),
    )
    expect(texts('[data-glass-drop] i')).toEqual(['apps', 'files', 'people'])
    await userEvent.type(input(), 'mai')
    expect(texts('[role="option"] i')).toEqual(['Mail'])
    await userEvent.type(input(), 'zz')
    expect(texts('[data-glass-empty] b')).toEqual(['Nothing here'])
  })

  it('lets its layers out under focus once it has been waited on, and takes them back in when typed in', async () => {
    const after = shallowRef(600_000)
    await mount(() => search({ layersAfter: after.value }))
    input().focus()
    await frames(3)
    expect(apart()).toBe(false)
    after.value = 30
    await expect.poll(apart).toBe(true)
    await userEvent.type(input(), 'n')
    expect(apart()).toBe(false)
  })

  it('looks in a layer when its droplet is pressed, and is off when disabled', async () => {
    const disabled = shallowRef(false)
    await mount(() => search({ layersAfter: 30, disabled: disabled.value }))
    input().focus()
    await expect.poll(apart).toBe(true)
    await press('[data-glass-drop]', 1)
    expect(chosen()).toEqual(['Files'])
    disabled.value = true
    await expect.poll(() => input().disabled).toBe(true)
  })

  it('draws from a backdrop on the webgl2 tier, grows into its results, and takes its glass off', async () => {
    const picture = backdrop('#00ff00', 400, 400)
    await mount(() => search({ tier: 'webgl2', backdrop: picture }))
    await expect.poll(() => field().dataset['glassTier'], { timeout: 15000 }).toBe('webgl2')
    await userEvent.type(input(), 'not')
    await expect.poll(() => field().offsetHeight, { timeout: 15000 }).toBeGreaterThan(120)
    const glass = field()
    unmount()
    expect(glass.querySelector('canvas')).toBeNull()
    expect(glass.dataset['glassTier']).toBeUndefined()
  }, 40000)
})
