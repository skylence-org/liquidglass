import { createRawSnippet } from 'svelte'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { GlassSearch, type GlassSearchItem, type GlassSearchLayer, type GlassSearchProps } from '../src/index.ts'
import { cleanup, frames, must, promised, render, scene, styled } from './helpers.ts'
import { reactive } from './reactive.svelte.ts'

beforeAll(async () => {
  await styled()
})
/** The mouse is taken off too: a press leaves it where it pressed, and what a later test draws there would come under it. */
afterEach(async () => {
  await cleanup()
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
  await frames()
}
/** Types, and lets what follows from it reach the page. */
const type = async (keys: string): Promise<void> => {
  if (document.activeElement !== input()) input().focus()
  await userEvent.keyboard(keys)
  await frames()
}
/** How many rows each list has that came onto the page to leave. */
const leavingRows = ({ addedNodes }: MutationRecord): number[] =>
  [...addedNodes]
    .filter((node): node is HTMLElement => node instanceof HTMLElement && 'glassLeaving' in node.dataset)
    .map((list) => list.querySelectorAll('[data-glass-item]').length)
/** A layer that finds one file for `f`, and fails for anything else. */
const remote: GlassSearchLayer = {
  value: 'remote',
  label: 'Remote',
  search: (query) => (query === 'f' ? Promise.resolve([item('foo.txt')]) : Promise.reject(new Error('down'))),
}
/** The name of what an icon is asked for. */
const icon = createRawSnippet((layer: () => GlassSearchLayer, of?: () => GlassSearchItem | undefined) => ({
  render: () => `<i>${of?.()?.value ?? layer().value}</i>`,
}))
const base: GlassSearchProps = { tier: 'css', layers: [apps, files, people], label: 'Search' }
const show = async (props: GlassSearchProps = base): Promise<void> => {
  render(GlassSearch, props)
  await frames(2)
}

describe('GlassSearch', () => {
  it('ranks what its layers have, completes the text, and the arrow keys move and wrap', async () => {
    await show()
    await type('not')
    expect(options()).toEqual(['Notes', 'notes.txt', 'Voice Notes'])
    expect(input().getAttribute('aria-expanded')).toBe('true')
    expect(texts('[role=status]')).toEqual(['3 results'])
    expect(texts('[data-glass-rest]')).toEqual(['es'])
    expect(marked()).toEqual(['Notes'])
    await type('{ArrowDown}')
    expect(marked()).toEqual(['notes.txt'])
    expect(input().getAttribute('aria-activedescendant')).toBe(must(all('[aria-selected="true"]')[0]).id)
    await type('{ArrowUp}')
    await type('{ArrowUp}')
    expect(marked()).toEqual(['Voice Notes'])
    await type('{ArrowDown}')
    await type('{Tab}')
    expect(input().value).toBe('Notes')
    expect(document.activeElement).toBe(input())
  })

  it('runs the action of the marked result on Enter, and empties once it has settled', async () => {
    const { promise, resolve } = promised()
    const onAction = vi.fn<(item: GlassSearchItem, layer: GlassSearchLayer) => Promise<void>>(() => promise)
    await show({ ...base, onAction })
    await type('mai')
    await type('{Enter}')
    expect(onAction.mock.calls.map(([found, layer]) => [found.value, layer.value])).toEqual([['Mail', 'apps']])
    expect(input().value).toBe('mai')
    resolve()
    await expect.poll(() => input().value).toBe('')
  })

  it('keeps what was typed since, when an older action settles', async () => {
    const { promise, resolve } = promised()
    await show({ ...base, onAction: () => promise })
    await type('mai')
    await type('{Enter}')
    await type('l')
    resolve()
    await frames(3)
    expect(input().value).toBe('mail')
  })

  // Safari sends the Enter that ends a composition after it, with `isComposing` false and the key code 229.
  it('leaves the keys of an input method to it: they choose no result and empty no field', async () => {
    const onAction = vi.fn<() => void>()
    await show({ ...base, onAction })
    await type('mai')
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
    await show({ ...base, onLayerChange })
    await type('not')
    expect(texts('[data-glass-pick]')).toEqual(['Apps', 'Files'])
    await press('[data-glass-pick]', 1)
    expect(onLayerChange).toHaveBeenLastCalledWith('files')
    expect(chosen()).toEqual(['Files'])
    expect(options()).toEqual(['notes.txt'])
    expect(document.activeElement).toBe(input())
    await type('{Escape}')
    expect(options()).toEqual(['notes.txt', 'report.pdf'])
    await type('{Backspace}')
    expect(chosen()).toEqual([])
  })

  it('has the caret after the text it starts with', async () => {
    await show({ ...base, defaultQuery: 'not' })
    input().focus()
    expect(input().selectionStart).toBe(3)
  })

  it('bound to functions that refuse, it asks and shows what its owner says', async () => {
    const asked: unknown[] = []
    await show({
      ...base,
      get query() {
        return 'ab'
      },
      set query(next: string | undefined) {
        asked.push(next)
      },
      get layer() {
        return 'files'
      },
      set layer(next: string | null | undefined) {
        asked.push(next)
      },
    })
    await type('{End}c')
    expect(asked).toEqual(['abc'])
    expect(input().value).toBe('ab')
    await press('[data-glass-chosen]')
    expect(asked).toEqual(['abc', null])
    expect(chosen()).toEqual(['Files'])
  })

  it('bound, it writes its text and follows it', async () => {
    const props = reactive<GlassSearchProps>({ ...base, query: '' })
    await show(props)
    await type('mai')
    expect(props.query).toBe('mai')
    expect(options()).toEqual(['Mail'])
    props.query = 'rep'
    await frames()
    expect(options()).toEqual(['report.pdf'])
    expect(input().value).toBe('rep')
  })

  it('lists what a layer answers later, and nothing of a search that failed', async () => {
    await show({ ...base, layers: [remote, apps] })
    await type('f')
    await expect.poll(options).toContain('foo.txt')
    await type('z')
    await expect.poll(options).toEqual([])
    await expect.poll(() => texts('[data-glass-empty]')).toEqual(['No results'])
    expect(input().getAttribute('aria-busy')).toBeNull()
  })

  it('says how many results there are, one in the singular, and in your words', async () => {
    const props = reactive<GlassSearchProps>({ ...base })
    await show(props)
    await type('mai')
    expect(texts('[role=status]')).toEqual(['1 result'])
    await type('zz')
    expect(texts('[role=status]')).toEqual(['No results'])
    props.status = (n) => `${n} gevonden`
    await frames()
    expect(texts('[role=status]')).toEqual(['0 gevonden'])
  })

  it('draws the icon snippet for a layer and for a result, and the empty snippet', async () => {
    const empty = createRawSnippet(() => ({ render: () => '<b>Nothing here</b>' }))
    await show({ ...base, icon, empty })
    expect(texts('[data-glass-drop] i')).toEqual(['apps', 'files', 'people'])
    await type('mai')
    expect(texts('[role="option"] i')).toEqual(['Mail'])
    await type('zz')
    expect(texts('[data-glass-empty] b')).toEqual(['Nothing here'])
  })

  it('lets its layers out under focus once it has been waited on, and takes them back in when typed in', async () => {
    const props = reactive<GlassSearchProps>({ ...base, layersAfter: 600_000 })
    await show(props)
    input().focus()
    await frames(3)
    expect(apart()).toBe(false)
    props.layersAfter = 1
    await expect.poll(apart).toBe(true)
    await type('n')
    expect(apart()).toBe(false)
  })

  it('looks in a layer when its droplet is pressed, and is off when disabled', async () => {
    const props = reactive<GlassSearchProps>({ ...base, layersAfter: 1 })
    await show(props)
    input().focus()
    await expect.poll(apart).toBe(true)
    await press('[data-glass-drop]', 1)
    expect(chosen()).toEqual(['Files'])
    props.disabled = true
    await frames()
    expect(input().disabled).toBe(true)
  })

  it('keeps its last results in the glass until it has shut', async () => {
    await show()
    await type('not')
    // The field has grown when its height is its results' (the css tier's transition).
    await expect.poll(() => field().getAnimations().length).toBe(0)
    // Written down as it comes: it goes by itself, maybe before a slow machine looks.
    const left: number[] = []
    const watch = new MutationObserver((records) => {
      left.push(...records.flatMap((record) => leavingRows(record)))
    })
    watch.observe(field(), { childList: true, subtree: true })
    await type('{Escape}')
    expect(options()).toEqual([])
    await expect.poll(() => document.querySelector('[data-glass-leaving]')).toBeNull()
    expect(left).toEqual([3])
    watch.disconnect()
  })

  it('draws from a backdrop on the webgl2 tier, grows into its results, and takes its glass off', async () => {
    await show({ ...base, tier: 'webgl2', backdrop: scene() })
    await expect.poll(() => field().dataset['glassTier'], { timeout: 15_000 }).toBe('webgl2')
    await type('not')
    await expect.poll(() => field().offsetHeight, { timeout: 15_000 }).toBeGreaterThan(120)
    const glass = field()
    await cleanup()
    expect(glass.querySelector('canvas')).toBeNull()
    expect(glass.dataset['glassTier']).toBeUndefined()
  }, 40_000)
})
