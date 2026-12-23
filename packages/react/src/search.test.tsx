import { useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vite-plus/test'
import { userEvent } from 'vite-plus/test/browser'

import { SEARCH_HEIGHT } from '@skylence-ai/liquidglass'

import { GlassSearch, type GlassSearchItem, type GlassSearchLayer } from './search.tsx'
import { frames } from './test-helpers.ts'

// The material and the field's look, as a page that imports glass.css has them.
beforeAll(async () => {
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = new URL('../../core/glass.css', import.meta.url).href
  const loaded = new Promise((resolve, reject) => {
    link.addEventListener('load', resolve)
    link.addEventListener('error', reject)
  })
  document.head.append(link)
  await loaded
})

let root: Root | null = null
let host: HTMLElement | null = null
let scene: HTMLCanvasElement | null = null
let sheet: HTMLStyleElement | null = null

function commit(node: ReactNode): void {
  flushSync(() => {
    root?.render(node)
  })
}

async function render(node: ReactNode): Promise<void> {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  commit(node)
  await frames()
}

/**
 * What every test leaves behind is taken away, the mouse too: a press leaves it where it pressed, and the files
 * after this one run in the same page, so glass they draw there would come under it (a fake hover). It waits in
 * the page's top left corner, in the body's margin, where no test draws anything that answers the pointer.
 */
async function tidy(): Promise<void> {
  root?.unmount()
  host?.remove()
  scene?.remove()
  sheet?.remove()
  root = null
  host = null
  scene = null
  sheet = null
  const corner = document.createElement('div')
  corner.style.cssText = 'position:fixed;left:0;top:0;width:4px;height:4px;z-index:2147483647'
  document.body.append(corner)
  await userEvent.hover(corner)
  corner.remove()
}

afterEach(tidy)

/** Four squares at the top left of the page, for the field to draw from. */
function backdrop(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 400
  canvas.height = 400
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:400px;height:400px'
  const ctx = canvas.getContext('2d')
  for (const [x, y, colour] of [
    [0, 0, '#ff0000'],
    [200, 0, '#00ff00'],
    [0, 200, '#0000ff'],
    [200, 200, '#ffff00'],
  ] as const) {
    if (ctx === null) break
    ctx.fillStyle = colour
    ctx.fillRect(x, y, 200, 200)
  }
  document.body.append(canvas)
  scene = canvas
  return canvas
}

const item = (label: string, more: Partial<GlassSearchItem> = {}): GlassSearchItem => ({ value: label, label, ...more })
const icon = (name: string): ReactNode => <i data-icon={name} />

const apps: GlassSearchLayer = {
  value: 'apps',
  label: 'Apps',
  icon: icon('apps'),
  items: [item('Notes'), item('Mail'), item('Music', { keywords: ['songs'] }), item('Voice Notes')],
}
const files: GlassSearchLayer = {
  value: 'files',
  label: 'Files',
  icon: icon('files'),
  items: [item('notes.txt'), item('report.pdf')],
}
const people: GlassSearchLayer = { value: 'people', label: 'People', icon: icon('people'), items: [item('Nora Ames')] }
const layers = [apps, files, people]

const input = (): HTMLInputElement => {
  const found = host?.querySelector<HTMLInputElement>('input[role="combobox"]')
  if (found === null || found === undefined) throw new Error('no field')
  return found
}
const field = (): HTMLElement => {
  const found = host?.querySelector<HTMLElement>('[data-glass-field]')
  if (found === null || found === undefined) throw new Error('no glass')
  return found
}
const rule = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-glass-rule]')
const all = (selector: string): HTMLElement[] => [...(host?.querySelectorAll<HTMLElement>(selector) ?? [])]
const texts = (selector: string): string[] => all(selector).map((el) => el.textContent)
const options = (): string[] => texts('[role="option"] [data-glass-label]')
const droplets = (): HTMLElement[] => all('[data-glass-drop]')
const chosen = (): string[] => texts('[data-glass-chosen]')
const selected = (): (string | null)[] => all('[role="option"]').map((el) => el.getAttribute('aria-selected'))
const hidden = (): (string | null)[] => droplets().map((el) => el.getAttribute('aria-hidden'))
const apart = (): boolean => Object.hasOwn(field().dataset, 'glassApart')
const out = (at: number): string | undefined => droplets()[at]?.style.getPropertyValue('--glass-drop-out')
const widths = (): number[] => all('[data-glass-search]').map((el) => el.offsetWidth)
/** A click on the `at`th element that matches. */
const press = async (selector: string, at: number): Promise<void> => {
  await userEvent.click(all(selector)[at] ?? document.body)
}
const pick = async (label: string): Promise<void> => {
  const chip = all('[data-glass-pick]').find((el) => el.textContent === label)
  await userEvent.click(chip ?? document.body)
}
/** A field with its text in state of its own, to be controlled from outside. */
function Kept(): ReactNode {
  const [query, setQuery] = useState('')
  return <GlassSearch tier="css" layers={layers} label="Search" query={query} onQueryChange={setQuery} />
}

/** A field that lets its layers out once it has been waited on for `after` ms. */
const waited = (after: number): ReactNode => (
  <GlassSearch tier="css" layers={layers} label="Search" layersAfter={after} />
)

/** What the remote layer answers: foo.txt to "f", and a failure to anything typed after it. */
const answer = (query: string): Promise<GlassSearchItem[]> =>
  query === 'f' ? Promise.resolve([item('foo.txt')]) : Promise.reject(new Error('down'))

describe('GlassSearch', () => {
  it('renders the field on the server, a search landmark with its glass and no tier', () => {
    const html = renderToString(<GlassSearch layers={layers} label="Search" placeholder="Search" />)
    expect(html).toContain('role="search"')
    expect(html).toContain('data-glass-field=""')
    expect(html).toContain('role="combobox"')
    expect(html).not.toContain('data-glass-tier')
  })

  it('is a combobox over a native input, and a field of a form', async () => {
    await render(
      <form>
        <GlassSearch tier="css" layers={layers} label="Search" name="q" />
      </form>,
    )
    expect(all('[role="search"]')).toHaveLength(1)
    expect(input().type).toBe('text')
    expect(input().getAttribute('aria-label')).toBe('Search')
    expect(input().getAttribute('aria-expanded')).toBe('false')
    await userEvent.type(input(), 'no')
    expect(new FormData(all('form')[0] as HTMLFormElement).get('q')).toBe('no')
  })

  it('lists what typing finds, best first, and the arrow keys and Enter choose', async () => {
    const onAction = vi.fn<(item: GlassSearchItem, layer: GlassSearchLayer) => unknown>()
    await render(<GlassSearch tier="css" layers={layers} label="Search" onAction={onAction} />)
    await userEvent.type(input(), 'not')
    expect(options()).toEqual(['Notes', 'notes.txt', 'Voice Notes'])
    expect(input().getAttribute('aria-expanded')).toBe('true')
    expect(input().getAttribute('aria-activedescendant')).toBe(all('[role="option"]')[0]?.id)
    expect(selected()).toEqual(['true', 'false', 'false'])
    await userEvent.keyboard('{ArrowDown}')
    expect(selected()).toEqual(['false', 'true', 'false'])
    await userEvent.keyboard('{Enter}')
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({ value: 'notes.txt' }),
      expect.objectContaining({ value: 'files' }),
    )
  })

  it('completes the text with the best match on Tab, and says how many results there are', async () => {
    await render(<GlassSearch tier="css" layers={layers} label="Search" />)
    await userEvent.type(input(), 'no')
    expect(texts('[data-glass-rest]')).toEqual(['tes'])
    expect(texts('[role="status"]')).toEqual(['4 results'])
    await userEvent.keyboard('{Tab}')
    expect(input().value).toBe('Notes')
  })

  it('shows a message when nothing matches', async () => {
    await render(<GlassSearch tier="css" layers={layers} label="Search" empty="Nothing here" />)
    await userEvent.type(input(), 'zzz')
    expect(texts('[data-glass-empty]')).toEqual(['Nothing here'])
    expect(texts('[role="status"]')).toEqual(['No results'])
  })

  it('says one result in the singular, and how many there are in your words', async () => {
    await render(<GlassSearch tier="css" layers={layers} label="Search" />)
    await userEvent.type(input(), 'mai')
    expect(texts('[role="status"]')).toEqual(['1 result'])
    commit(<GlassSearch tier="css" layers={layers} label="Search" status={(n) => `${n} gevonden`} />)
    expect(texts('[role="status"]')).toEqual(['1 gevonden'])
    await userEvent.type(input(), 'zz')
    expect(texts('[role="status"]')).toEqual(['0 gevonden'])
  })

  it('empties the field once the action has settled, and not under what was typed since (their review 24)', async () => {
    // Each action settles when the test says so, not after a time: what was typed meanwhile is typed before it does.
    const settle: (() => void)[] = []
    const onAction = vi.fn<() => Promise<void>>(
      () =>
        new Promise<void>((done) => {
          settle.push(done)
        }),
    )
    await render(<GlassSearch tier="css" layers={layers} label="Search" onAction={onAction} />)
    await userEvent.type(input(), 'not')
    await userEvent.keyboard('{Enter}')
    expect(onAction).toHaveBeenCalledTimes(1)
    settle[0]?.()
    await expect.poll(() => input().value).toBe('')
    await userEvent.type(input(), 'not')
    await userEvent.keyboard('{Enter}')
    await userEvent.type(input(), 'e')
    expect(onAction).toHaveBeenCalledTimes(2)
    settle[1]?.()
    // The settled action has had its say by the next frames: the field is as it was typed.
    await frames(3)
    expect(input().value).toBe('note')
  })

  // Their 3.4.22 counts what the user does, not the text: a new search is left alone even when it reads the same.
  it('leaves a new search alone when it reads the same as the one acted on, or only its layer is new', async () => {
    const settle: (() => void)[] = []
    const onAction = (): Promise<void> =>
      new Promise<void>((done) => {
        settle.push(done)
      })
    await render(<GlassSearch tier="css" layers={layers} label="Search" onAction={onAction} />)
    await userEvent.type(input(), 'not')
    await userEvent.keyboard('{Enter}{Backspace}t')
    settle[0]?.()
    await frames(3)
    expect(input().value).toBe('not')
    await userEvent.keyboard('{Enter}')
    all('[data-glass-chips] button').at(-1)?.click()
    await frames(1)
    settle[1]?.()
    await frames(3)
    expect(settle).toHaveLength(2)
    expect(input().value).toBe('not')
  })

  it('keeps the text of an action that failed', async () => {
    const onAction = vi.fn<() => Promise<never>>(() => Promise.reject(new Error('no')))
    await render(<GlassSearch tier="css" layers={layers} label="Search" onAction={onAction} />)
    await userEvent.type(input(), 'not')
    await userEvent.keyboard('{Enter}')
    // The action has failed, and the frames after it have had their say: the text stands.
    await expect(onAction.mock.results[0]?.value).rejects.toThrow('no')
    await frames(3)
    expect(input().value).toBe('not')
  })

  it('does not keep the answer of a search that failed as a match for what was typed since (their review 20)', async () => {
    const remote: GlassSearchLayer = {
      value: 'remote',
      label: 'Remote',
      icon: icon('remote'),
      search: (query) => answer(query),
    }
    await render(<GlassSearch tier="css" layers={[remote, apps]} label="Search" />)
    await userEvent.type(input(), 'f')
    await expect.poll(options, { timeout: 2000 }).toContain('foo.txt')
    await userEvent.type(input(), 'z')
    await expect.poll(options, { timeout: 2000 }).toEqual([])
  })

  // Safari sends the Enter that ends a composition after it, with `isComposing` false and the key code 229.
  it('leaves the keys of an input method to it: they choose no result and empty no field', async () => {
    const onAction = vi.fn<() => void>()
    await render(<GlassSearch tier="css" layers={layers} label="Search" onAction={onAction} />)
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
    await render(<GlassSearch tier="css" layers={layers} label="Search" onLayerChange={onLayerChange} />)
    await userEvent.type(input(), 'not')
    expect(texts('[data-glass-pick]')).toEqual(['Apps', 'Files'])
    await pick('Files')
    expect(onLayerChange).toHaveBeenLastCalledWith('files')
    expect(all('[data-glass-chosen]').map((el) => el.getAttribute('aria-pressed'))).toEqual(['true'])
    expect(options()).toEqual(['notes.txt'])
    expect(document.activeElement).toBe(input())
    await userEvent.keyboard('{Escape}')
    expect(input().value).toBe('')
    expect(options()).toEqual(['notes.txt', 'report.pdf'])
    await userEvent.keyboard('{Backspace}')
    expect(chosen()).toEqual([])
    expect(onLayerChange).toHaveBeenLastCalledWith(null)
  })

  it('takes its text and its layer from you when you pass them, and tells you what they would become', async () => {
    const onQueryChange = vi.fn<(query: string) => void>()
    const onLayerChange = vi.fn<(layer: string | null) => void>()
    await render(
      <GlassSearch
        tier="css"
        layers={layers}
        label="Search"
        query="ab"
        onQueryChange={onQueryChange}
        layer="files"
        onLayerChange={onLayerChange}
      />,
    )
    expect(chosen()).toEqual(['Files'])
    await userEvent.type(input(), 'c')
    expect(onQueryChange).toHaveBeenLastCalledWith('abc')
    expect(input().value).toBe('ab')
    await press('[data-glass-chosen]', 0)
    expect(onLayerChange).toHaveBeenLastCalledWith(null)
    expect(chosen()).toEqual(['Files'])
  })

  it('follows the text you keep in state', async () => {
    await render(<Kept />)
    await userEvent.type(input(), 'mai')
    expect(input().value).toBe('mai')
    expect(options()).toEqual(['Mail'])
  })

  it('is off when it is disabled, its layers too', async () => {
    await render(<GlassSearch tier="css" layers={layers} label="Search" disabled layersAfter={0} />)
    expect(input().disabled).toBe(true)
    // Waited on by the pointer, with a wait of 0: a field that counted it would have its layers out within these frames.
    await expect.poll(() => droplets()).toHaveLength(3)
    await userEvent.hover(field())
    await frames(3)
    expect(apart()).toBe(false)
  })

  it('takes the width of your class or style over its own 20 rem (their review 8)', async () => {
    sheet = document.createElement('style')
    sheet.textContent = '.wide { width: 360px }'
    document.head.append(sheet)
    await render(
      <div>
        <GlassSearch tier="css" layers={layers} label="A" className="wide" id="a" />
        <GlassSearch tier="css" layers={layers} label="B" style={{ width: 340 }} id="b" />
        <GlassSearch tier="css" layers={layers} label="C" id="c" />
      </div>,
    )
    expect(widths()).toEqual([360, 340, 320])
  })

  it('lets its layers out under focus once it has been waited on, and takes them back in when typed in', async () => {
    // Waited on for ten minutes to begin with: no timer can have run out when the droplets are read, however slow
    // the frames are. Then the wait is cut to 30 ms, and under focus the layers come out once it is over.
    await render(waited(600_000))
    // The droplets are put in by an effect after the first frame: waited for, not read the moment the glass is up.
    await expect.poll(() => droplets().map((d) => d.getAttribute('aria-label'))).toEqual(['Apps', 'Files', 'People'])
    input().focus()
    await frames(3)
    expect(apart()).toBe(false)
    expect(hidden()).toEqual(['true', 'true', 'true'])
    commit(waited(30))
    await expect.poll(apart).toBe(true)
    expect(hidden()).toEqual([null, null, null])
    await userEvent.type(input(), 'n')
    expect(apart()).toBe(false)
  })

  it('lets go of its open state when it is emptied while its droplets are still melting back in', async () => {
    await render(<GlassSearch tier="css" layers={layers} label="Search" layersAfter={30} />)
    input().focus()
    await expect.poll(apart).toBe(true)
    // Typed and taken back within the melt: the field never grew, so no height transition ends.
    await userEvent.keyboard('n{Backspace}')
    const search = document.querySelector<HTMLElement>('[data-glass-search]')
    await expect.poll(() => search?.dataset['open'], { timeout: 2000 }).toBeUndefined()
    expect(document.querySelector('[data-glass-leaving]')).toBeNull()
  })

  // Their 3.4.24: the line under the field fades out (200 ms, opacity only) as the last letter goes, not when the glass has shut.
  // (Here the field shuts in under 200 ms, so what is read is that it is going, not that it is gone.)
  it('fades the line under the field as soon as the field is emptied', async () => {
    await render(<GlassSearch tier="css" layers={layers} label="Search" layersAfter={30} />)
    await userEvent.type(input(), 'n')
    // The field has grown over its results (else it shuts at once and nothing is left to fade).
    await expect.poll(() => field().offsetHeight).toBeGreaterThan(SEARCH_HEIGHT + 0.5)
    expect(getComputedStyle(rule()!).opacity).toBe('1')
    await userEvent.keyboard('{Backspace}')
    // The glass is still shutting over the results (the line is there), and the line is already going.
    await frames(2)
    expect(rule()).not.toBeNull()
    expect(Number(getComputedStyle(rule()!).opacity)).toBeLessThan(1)
  })

  it('looks in a layer when its droplet is pressed', async () => {
    await render(<GlassSearch tier="css" layers={layers} label="Search" layersAfter={30} />)
    input().focus()
    await expect.poll(apart).toBe(true)
    await press('[data-glass-drop]', 1)
    expect(chosen()).toEqual(['Files'])
    expect(options()).toEqual(['notes.txt', 'report.pdf'])
  })

  it('is usable without WebGL2: a frosted bar on the css tier, with no canvas', async () => {
    await render(<GlassSearch tier="css" layers={layers} label="Search" id="s" />)
    expect(field().dataset['glassTier']).toBe('css')
    expect(field().querySelector('canvas')).toBeNull()
    const s = getComputedStyle(field())
    expect(s.borderTopLeftRadius).toBe('24px')
    expect(s.height).toBe('48px')
    await userEvent.type(input(), 'not')
    await expect.poll(() => field().style.getPropertyValue('--glass-search-height')).not.toBe('48')
    expect(options()).toHaveLength(3)
  })

  // One drawn field for all of it, and no more frames of it than it needs: CI draws it in software beside the
  // other files' glass, and every frame of it holds up theirs. (The droplets out to the full are pictured by
  // e2e/search-glass.spec.ts; shutting is the same on the css tier.) The waits allow for those slow frames.
  it('draws from a backdrop on the webgl2 tier, buds its droplets, grows into its results, and takes its glass off when it unmounts', async () => {
    await render(<GlassSearch backdrop={backdrop()} layers={layers} label="Search" layersAfter={30} />)
    await expect.poll(() => field().dataset['glassTier'], { timeout: 15000 }).toBe('webgl2')
    expect(field().querySelector('canvas')).not.toBeNull()
    input().focus()
    await expect.poll(() => out(0), { timeout: 15000 }).not.toBe('')
    await userEvent.type(input(), 'not')
    await expect.poll(() => field().offsetHeight, { timeout: 15000 }).toBeGreaterThan(120)
    const first = droplets()[0]
    const glass = field()
    root?.unmount()
    root = null
    expect(glass.querySelector('canvas')).toBeNull()
    expect(first?.style.getPropertyValue('--glass-drop-out')).toBe('')
    await frames()
  }, 40000)

  it('leaves the mouse where nothing the next test draws lies under it', async () => {
    await render(<GlassSearch tier="css" layers={layers} label="Search" layersAfter={30} />)
    input().focus()
    await expect.poll(apart).toBe(true)
    await press('[data-glass-drop]', 0)
    await tidy()
    // What a test after this one draws in the page: no pointer comes onto it.
    const next = document.createElement('div')
    next.style.cssText = 'position:absolute;left:8px;top:8px;width:400px;height:400px'
    let entered = 0
    next.addEventListener('pointerenter', () => {
      entered++
    })
    document.body.append(next)
    await frames(30)
    next.remove()
    expect(entered).toBe(0)
  })
})
